import cv2
import numpy as np
import base64

# ---- AKAZE descriptor (rotation + scale invariant) ----
_akaze = cv2.AKAZE_create(
    descriptor_type=cv2.AKAZE_DESCRIPTOR_MLDB,
    descriptor_size=0,
    descriptor_channels=3,
    threshold=0.0003,   # Lower → more keypoints on low-texture palms
    nOctaves=4,
    nOctaveLayers=4,
)

# ---- BFMatcher for binary AKAZE descriptors ----
_bf = cv2.BFMatcher(cv2.NORM_HAMMING)


def base64_to_cv2(base64_str: str):
    """Converts a base64 string to an OpenCV BGR image."""
    if "," in base64_str:
        base64_str = base64_str.split(",")[1]
    img_data = base64.b64decode(base64_str)
    np_arr   = np.frombuffer(img_data, np.uint8)
    return cv2.imdecode(np_arr, cv2.IMREAD_COLOR)


def _is_likely_palm(gray: np.ndarray) -> bool:
    """
    Lightweight check to confirm the frame contains a palm-like texture.
    Works for close-cropped, dark/IR, or colour webcam images.

    Criteria (ANY must pass):
      A) Enough variance  — a palm has gradients (lines/veins/ridges).
      B) Edge density     — palm lines produce noticeable edges.
      C) CLAHE histogram  — after contrast enhancement, peak is not at extremes.
    """
    h, w = gray.shape
    if h < 32 or w < 32:
        return False

    # --- A: variance ---
    var = float(np.var(gray))
    if var > 80:          # palm always has some texture variance
        return True

    # --- B: edge density ---
    edges = cv2.Canny(gray, 20, 60)
    edge_ratio = np.count_nonzero(edges) / (h * w)
    if edge_ratio > 0.02:   # at least 2 % edge pixels
        return True

    # --- C: CLAHE peak not at extremes ---
    clahe = cv2.createCLAHE(clipLimit=4.0, tileGridSize=(8, 8))
    enh   = clahe.apply(gray)
    hist  = cv2.calcHist([enh], [0], None, [256], [0, 256]).flatten()
    peak  = int(np.argmax(hist))
    if 10 < peak < 245:     # peak not stuck at black or white
        return True

    return False


def _apply_gamma(img: np.ndarray, gamma: float = 1.5) -> np.ndarray:
    """Brighten dark regions via gamma correction (gamma > 1 brightens)."""
    inv_gamma = 1.0 / gamma
    table = np.array([
        ((i / 255.0) ** inv_gamma) * 255
        for i in range(256)
    ], dtype=np.uint8)
    return cv2.LUT(img, table)


def _unsharp_mask(img: np.ndarray, radius: int = 3, amount: float = 2.5) -> np.ndarray:
    """Unsharp masking: sharpens edges (palm lines) aggressively."""
    blurred = cv2.GaussianBlur(img, (radius * 2 + 1, radius * 2 + 1), 0)
    sharpened = cv2.addWeighted(img, 1.0 + amount, blurred, -amount, 0)
    return np.clip(sharpened, 0, 255).astype(np.uint8)


def _preprocess_palm(img: np.ndarray) -> np.ndarray | None:
    """
    Converts a close-cropped palm image (full-frame or nearly full-frame)
    into a normalised 256×256 grayscale patch ready for AKAZE.

    Pipeline (boosted for low-quality webcams):
      1. Resize to 512×512
      2. Convert to grayscale
      3. Gamma correction — brighten dark/shadowy captures
      4. CLAHE pass 1 — very strong, brings out faint lines
      5. Unsharp masking — sharpens palm crease edges
      6. Bilateral filter — smooths noise while preserving edges
      7. CLAHE pass 2 — medium, redistributes histogram
      8. Top-hat transform — isolates fine line structures
      9. Blend original enhanced + top-hat to amplify lines
     10. Resize to 256×256
    """
    if img is None:
        return None

    # 1. Normalise input resolution
    resized = cv2.resize(img, (512, 512), interpolation=cv2.INTER_AREA)

    # 2. Grayscale
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    # 3. Gamma correction — lift shadow regions so lines become visible
    gamma_corrected = _apply_gamma(gray, gamma=1.6)

    # 4. CLAHE pass 1 — aggressive, high clip limit for low-contrast webcam feeds
    clahe1 = cv2.createCLAHE(clipLimit=12.0, tileGridSize=(8, 8))
    enh1   = clahe1.apply(gamma_corrected)

    # 5. Unsharp mask — make palm creases crisp
    sharp = _unsharp_mask(enh1, radius=2, amount=2.0)

    # 6. Bilateral filter — reduce sensor noise without blurring lines
    bilat = cv2.bilateralFilter(sharp, d=9, sigmaColor=40, sigmaSpace=40)

    # 7. CLAHE pass 2 — equalise again after sharpening
    clahe2 = cv2.createCLAHE(clipLimit=6.0, tileGridSize=(16, 16))
    enh2   = clahe2.apply(bilat)

    # 8. Top-hat transform — isolates fine dark lines (creases) on bright palm
    kernel  = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    tophat  = cv2.morphologyEx(enh2, cv2.MORPH_BLACKHAT, kernel)

    # 9. Blend: add top-hat lines back into enhanced image (amplifies lines)
    blended = cv2.addWeighted(enh2, 1.0, tophat, 1.5, 0)
    blended = np.clip(blended, 0, 255).astype(np.uint8)

    # 10. Resize to feature-extraction resolution
    final = cv2.resize(blended, (256, 256), interpolation=cv2.INTER_AREA)
    return final


def extract_features(img):
    """
    Palm feature extraction pipeline for close-cropped palm images.

    Steps:
      1. Basic image validity check
      2. Grayscale + _is_likely_palm gate
      3. _preprocess_palm  → normalised 256×256 grayscale
      4. AKAZE keypoints + descriptors

    Returns (keypoints, descriptors, processed_base64) or (None, None, None).
    """
    if img is None:
        return None, None, None

    # Quick grayscale for the palm check
    gray_raw = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    if not _is_likely_palm(gray_raw):
        print("[vision] Palm check failed – image does not look like a palm.")
        return None, None, None

    # Preprocess
    processed = _preprocess_palm(img)
    if processed is None:
        return None, None, None

    # AKAZE
    keypoints, descriptors = _akaze.detectAndCompute(processed, None)

    print(
        f"[vision] keypoints={len(keypoints) if keypoints else 0}, "
        f"descriptors={len(descriptors) if descriptors is not None else 0}"
    )

    # --- Visualisation: glowing palm line map ---
    # 1. Extract crease lines with Canny on the enhanced image
    edges = cv2.Canny(processed, threshold1=30, threshold2=80)

    # 2. Dilate lines slightly so they're clearly visible (not 1-px thin)
    line_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2, 2))
    edges_thick = cv2.dilate(edges, line_kernel, iterations=1)

    # 3. Soft glow: blur a copy and blend for bloom effect
    glow = cv2.GaussianBlur(edges_thick, (7, 7), 0)
    glow_blend = cv2.addWeighted(edges_thick, 0.8, glow, 0.6, 0)
    glow_blend = np.clip(glow_blend, 0, 255).astype(np.uint8)

    # 4. Dark background with the enhanced grayscale dimly visible
    dark_bg = (processed.astype(np.float32) * 0.12).astype(np.uint8)
    dark_bg_bgr = cv2.cvtColor(dark_bg, cv2.COLOR_GRAY2BGR)

    # 5. Colour the lines bright green-cyan (BGR: 180, 255, 60)
    line_mask = glow_blend.astype(np.float32) / 255.0
    green_layer = np.zeros_like(dark_bg_bgr, dtype=np.float32)
    green_layer[:, :, 0] = line_mask * 120   # B
    green_layer[:, :, 1] = line_mask * 255   # G
    green_layer[:, :, 2] = line_mask * 40    # R

    # 6. Composite: background + green lines
    vis_bgr = np.clip(dark_bg_bgr.astype(np.float32) + green_layer, 0, 255).astype(np.uint8)

    # 7. Overlay a subtle scan-line grid for a sci-fi look
    for y in range(0, vis_bgr.shape[0], 8):
        vis_bgr[y, :, 1] = np.clip(vis_bgr[y, :, 1].astype(np.int32) + 8, 0, 255).astype(np.uint8)

    _, buffer = cv2.imencode(".jpg", vis_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
    processed_base64 = base64.b64encode(buffer).decode("utf-8")

    return keypoints, descriptors, processed_base64


def compare_features(desc1, desc2):
    """
    kNN match + Lowe's ratio test on AKAZE descriptors.
    Returns number of good matches.
    """
    if desc1 is None or desc2 is None:
        return 0
    if len(desc1) < 2 or len(desc2) < 2:
        return 0

    try:
        knn_matches  = _bf.knnMatch(desc1, desc2, k=2)
        good_matches = [
            m for pair in knn_matches
            if len(pair) == 2
            for m, n in [pair]
            if m.distance < 0.75 * n.distance
        ]
        return len(good_matches)
    except Exception as e:
        print(f"[vision] matching error: {e}")
        return 0
