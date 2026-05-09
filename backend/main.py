from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
import uuid
import numpy as np

from vision import base64_to_cv2, extract_features, compare_features

app = FastAPI(title="Palm Pay Backend")

# Allow CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PROFILES_DIR = "profiles"
os.makedirs(PROFILES_DIR, exist_ok=True)

# In-memory store for descriptors: { "profile_id": {"name": "...", "descriptors": np.ndarray} }
profiles_db = {}

def load_profiles():
    for filename in os.listdir(PROFILES_DIR):
        if filename.endswith(".npy"):
            profile_id = filename.replace(".npy", "")
            name_file = os.path.join(PROFILES_DIR, f"{profile_id}.txt")
            if os.path.exists(name_file):
                with open(name_file, "r") as f:
                    name = f.read().strip()
            else:
                name = "Unknown"
            
            descriptors = np.load(os.path.join(PROFILES_DIR, filename))
            profiles_db[profile_id] = {"name": name, "descriptors": descriptors}

load_profiles()

class RegisterRequest(BaseModel):
    name: str
    image: str # Base64 string

class RecognizeRequest(BaseModel):
    image: str # Base64 string

@app.post("/register")
async def register(req: RegisterRequest):
    img = base64_to_cv2(req.image)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image")
    
    keypoints, descriptors, processed_base64 = extract_features(img)
    if descriptors is None:
        raise HTTPException(
            status_code=400,
            detail="No palm detected. Please hold your open palm clearly in front of the camera."
        )
    if len(descriptors) < 20:
        raise HTTPException(
            status_code=400,
            detail="Not enough palm features extracted. Try better lighting and keep your palm flat."
        )
    
    profile_id = str(uuid.uuid4())
    
    # Save to disk
    np.save(os.path.join(PROFILES_DIR, f"{profile_id}.npy"), descriptors)
    with open(os.path.join(PROFILES_DIR, f"{profile_id}.txt"), "w") as f:
        f.write(req.name)
        
    # Save to in-memory db
    profiles_db[profile_id] = {"name": req.name, "descriptors": descriptors}
    
    return {"message": "Profile registered successfully", "profile_id": profile_id, "name": req.name, "processed_image": processed_base64}

@app.post("/recognize")
async def recognize(req: RecognizeRequest):
    img = base64_to_cv2(req.image)
    if img is None:
        raise HTTPException(status_code=400, detail="Invalid image")
    
    _, descriptors, processed_base64 = extract_features(img)
    if descriptors is None:
        raise HTTPException(
            status_code=400,
            detail="No palm detected. Please hold your open palm clearly in front of the camera."
        )
    
    best_match_name = None
    best_match_score = 0
    
    # Compare with all registered profiles
    for profile_id, data in profiles_db.items():
        score = compare_features(descriptors, data["descriptors"])
        print(f"[recognize] '{data['name']}' score: {score}")
        if score > best_match_score:
            best_match_score = score
            best_match_name = data["name"]
            
    # Threshold tuned for AKAZE + Lowe's ratio test on CLAHE-enhanced grayscale
    THRESHOLD = 8
    print(f"[recognize] best='{best_match_name}' score={best_match_score} threshold={THRESHOLD}")
    if best_match_name and best_match_score > THRESHOLD:
        return {"match": True, "name": best_match_name, "score": best_match_score, "processed_image": processed_base64}
    else:
        return {"match": False, "message": "No matching profile found.", "highest_score": best_match_score, "processed_image": processed_base64}
