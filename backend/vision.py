import cv2
import numpy as np
import base64
from skimage.morphology import skeletonize   # kept for visualization only

# ---- AKAZE descriptor (rotation + scale invariant) ----
_akaze = cv2.AKAZE_create()

# ---- BFMatcher for binary AKAZE descriptors ----
_bf = cv2.BFMatcher(cv2.NORM_HAMMING)

# ---- Skin colour bounds in YCrCb space ----
_SKIN_LOWER = np.array([0,   133,  77], dtype=np.uint8)
_SKIN_UPPER = np.array([255, 173, 127], dtype=np.uint8)


def base64_to_cv2(base64_str: str):
    """Converts a base64 string to an OpenCV BGR image."""
    if "," in base64_str:
        base64_str = base64_str.split(",")[1]
    img_data = base64.b64decode(base64_str)
    np_arr   = np.frombuffer(img_data, np.uint8)
    return cv2.imdecode(np_arr, cv2.IMREAD_COLOR)


def _detect_palm_roi(img):
    """
    Detects the hand/palm using skin-colour segmentation (YCrCb).
    Returns a 256×256 orientation-normalised palm crop, or None.
    """
    img_h, img_w = img.shape[:2]
    img_area     = img_h * img_w

    # Skin segmentation
    ycrcb     = cv2.cvtColor(img, cv2.COLOR_BGR2YCrCb)
    skin_mask = cv2.inRange(ycrcb, _SKIN_LOWER, _SKIN_UPPER)

    # Morphological cleanup
    k_big   = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    k_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7,  7))
    skin_mask = cv2.morphologyEx(skin_mask, cv2.MORPH_CLOSE, k_big)
    skin_mask = cv2.morphologyEx(skin_mask, cv2.MORPH_OPEN,  k_small)
    skin_mask = cv2.dilate(skin_mask, k_big, iterations=1)

    # Largest skin contour
    contours, _ = cv2.findContours(skin_mask, cv2.RETR_EXTERNAL,
                                    cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None

    largest = max(contours, key=cv2.contourArea)
    area    = cv2.contourArea(largest)

    # Palm must be at least 5 % of the frame
    if area < img_area * 0.05:
        return None

    M = cv2.moments(largest)
    if M['m00'] == 0:
        return None

    cx = int(M['m10'] / M['m00'])
    cy = int(M['m01'] / M['m00'])

    # Principal-axis angle from second moments
    mu20 = M['mu20'] / M['m00']
    mu02 = M['mu02'] / M['m00']
    mu11 = M['mu11'] / M['m00']
    angle = 0.5 * np.degrees(np.arctan2(2.0 * mu11, mu20 - mu02))

    # Rotate so the palm is upright
    rot_mat = cv2.getRotationMatrix2D((cx, cy), angle, 1.0)
    rotated = cv2.warpAffine(img, rot_mat, (img_w, img_h),
                              flags=cv2.INTER_LINEAR,
                              borderMode=cv2.BORDER_REFLECT)

    # Square crop around palm centroid
    crop_half = max(int(np.sqrt(area) * 0.55), 80)
    x1 = max(0, cx - crop_half)
    y1 = max(0, cy - crop_half)
    x2 = min(img_w, cx + crop_half)
    y2 = min(img_h, cy + crop_half)

    roi = rotated[y1:y2, x1:x2]
    if roi.size == 0 or roi.shape[0] < 32 or roi.shape[1] < 32:
        return None

    return cv2.resize(roi, (256, 256))


def extract_features(img):
    """
    Palm feature extraction pipeline:
      1. Skin-colour palm detection / rejection
      2. Orientation-normalised 256×256 crop
      3. Grayscale → CLAHE → Gaussian blur   (stable base image)
      4. AKAZE keypoints + descriptors        (rotation-invariant matching)

    Visualisation image uses adaptive threshold (shows vein structure).

    Returns (keypoints, descriptors, processed_base64) or (None, None, None).
    """
    if img is None:
        return None, None, None

    # ---- 1 & 2: palm detection + crop ----
    palm_roi = _detect_palm_roi(img)
    if palm_roi is None:
        return None, None, None

    # ---- 3: grayscale ----
    gray = cv2.cvtColor(palm_roi, cv2.COLOR_BGR2GRAY)

    # ---- 4: CLAHE (boosts palm-line/vein contrast) ----
    clahe    = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)

    # ---- 5: gentle blur (stabilise descriptor across captures) ----
    blur = cv2.GaussianBlur(enhanced, (3, 3), 0)

    # ---- 6: AKAZE on the enhanced grayscale (NOT the skeleton) ----
    keypoints, descriptors = _akaze.detectAndCompute(blur, None)

    print(f"[vision] keypoints detected: {len(keypoints) if keypoints else 0}, "
          f"descriptors: {len(descriptors) if descriptors is not None else 0}")

    # ---- Visualisation: adaptive threshold to show palm lines ----
    vis = cv2.adaptiveThreshold(
        blur, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        11, 2
    )
    _, buffer = cv2.imencode('.jpg', vis)
    processed_base64 = base64.b64encode(buffer).decode('utf-8')

    return keypoints, descriptors, processed_base64


def compare_features(desc1, desc2):
    """
    kNN match + Lowe's ratio test on AKAZE descriptors.
    Returns good-match count.
    """
    if desc1 is None or desc2 is None:
        return 0
    if len(desc1) < 2 or len(desc2) < 2:
        return 0

    try:
        knn_matches  = _bf.knnMatch(desc1, desc2, k=2)
        good_matches = []
        for pair in knn_matches:
            if len(pair) == 2:
                m, n = pair
                if m.distance < 0.75 * n.distance:
                    good_matches.append(m)
        return len(good_matches)
    except Exception as e:
        print(f"[vision] matching error: {e}")
        return 0
