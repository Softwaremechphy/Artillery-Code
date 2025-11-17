import asyncio
import json
import threading
import serial
from typing import List, Dict
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, validator
import uvicorn
import re

# ---------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------
HOST = "0.0.0.0"
PORT = 8001

# Soldiers with initial lat/lon (heading now received from Zigbee)
SOLDIERS = [
    {"soldier_id": 1, "lat": 28.543486, "lon": 77.187493},
    {"soldier_id": 2, "lat": 28.543161, "lon": 77.187595},
    {"soldier_id": 3, "lat": 28.543438, "lon": 77.187767},
    {"soldier_id": 4, "lat": 28.543187, "lon": 77.187925},
    {"soldier_id": 5, "lat": 28.543765, "lon": 77.188570},
]

VALID_SOLDIER_IDS = [s["soldier_id"] for s in SOLDIERS]

SEND_INTERVAL = 1.0  # seconds between sending all updates

# Zigbee Serial Configuration
ZIGBEE_PORT = "COM14"
ZIGBEE_BAUD_RATE = 9600

# Global serial connection
ser = None

# Global dictionary to store received headings for each soldier_id (gun_id)
soldier_headings: Dict[int, float] = {sid: 0.0 for sid in VALID_SOLDIER_IDS}

# Lock for thread-safe updates to soldier_headings
heading_lock = threading.Lock()

# ---------------------------------------------------------------------
# Zigbee Serial Functions
# ---------------------------------------------------------------------
def read_from_xbee():
    """Background thread to continuously read from Zigbee and parse headings"""
    global ser
    # Regex pattern for "gun_id heading" e.g., "1 145.0"
    pattern = re.compile(r'^(\d+)\s+([\d\.\-]+)$')
    
    while True:
        try:
            if ser and ser.in_waiting > 0:
                msg = ser.readline().decode('utf-8', errors='ignore').strip()
                if msg:
                    print(f"\n📩 Received from Zigbee: {msg}")
                    
                    # Parse for gun_id and heading
                    match = pattern.match(msg)
                    if match:
                        gun_id = int(match.group(1))
                        heading = float(match.group(2))
                        
                        if gun_id in VALID_SOLDIER_IDS:
                            with heading_lock:
                                soldier_headings[gun_id] = heading
                            print(f"   → Updated heading for soldier_id {gun_id}: {heading}°")
                        else:
                            print(f"   → Ignored: Invalid soldier_id {gun_id}")
                    else:
                        print(f"   → Ignored: Does not match 'gun_id heading' format")
                        
        except Exception as e:
            print(f"\n[Error reading serial]: {e}")
            break

def init_serial():
    """Initialize serial connection to Zigbee module"""
    global ser
    try:
        ser = serial.Serial(ZIGBEE_PORT, ZIGBEE_BAUD_RATE, timeout=1)
        print(f"✅ Connected to XBee on {ZIGBEE_PORT} at {ZIGBEE_BAUD_RATE} baud.")
        # Start background thread to read incoming messages
        threading.Thread(target=read_from_xbee, daemon=True).start()
    except serial.SerialException as e:
        print(f"❌ [Error]: Could not open port {ZIGBEE_PORT}. Is the XBee connected? Details: {e}")
    except Exception as e:
        print(f"❌ [Unexpected serial error]: {e}")

def send_to_zigbee(gun_id: str, x: float, y: float, z: float) -> bool:
    """Send correction data to Zigbee module"""
    global ser
    if not ser or not ser.is_open:
        print("❌ Zigbee connection not available")
        return False
    
    try:
        # Format: "gun_id x y z" (space-separated)
        msg = f"{gun_id} {x} {y} {z}\n"
        ser.write(msg.encode('utf-8'))
        print(f"📤 Sent to Zigbee: {msg.strip()}")
        return True
    except Exception as e:
        print(f"❌ [Error sending to Zigbee]: {e}")
        return False

# ---------------------------------------------------------------------
# Pydantic Models for Payload Validation
# ---------------------------------------------------------------------
class Correction(BaseModel):
    gun_id: str  # Changed to string to match your JS code
    x: float
    y: float
    z: float

    @validator('x', 'y', 'z')
    def validate_coordinates(cls, v):
        if not (-360 <= v <= 360):  # Angular corrections in degrees
            raise ValueError(f'Invalid coordinate value: {v}. Must be between -360 and 360 degrees')
        return v

class ZigbeeOverridePayload(BaseModel):
    corrections: List[Correction]

    @validator('corrections')
    def validate_corrections_list(cls, v):
        if not v:
            raise ValueError('At least one correction is required')
        return v

# ---------------------------------------------------------------------
# FastAPI App Setup
# ---------------------------------------------------------------------
app = FastAPI(title="Zigbee Gun Correction API")

# Add CORS middleware to allow requests from your Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """Initialize Zigbee connection on server startup"""
    print("🚀 Starting Zigbee Gun Correction Server...")
    init_serial()

@app.on_event("shutdown")
async def shutdown_event():
    """Clean up Zigbee connection on server shutdown"""
    global ser
    if ser and ser.is_open:
        ser.close()
    print("🔌 Disconnected from Zigbee.")

# ---------------------------------------------------------------------
# Zigbee Override API Endpoint
# ---------------------------------------------------------------------
@app.post("/api/zigbee-override")
async def zigbee_override(payload: ZigbeeOverridePayload):
    """
    Receive gun position corrections from frontend and send to Zigbee
    
    Expected payload format:
    {
        "corrections": [
            {"gun_id": "GUN001", "x": 1.5, "y": -2.3, "z": 0.8},
            {"gun_id": "GUN002", "x": 0.5, "y": 1.2, "z": -1.5}
        ]
    }
    """
    global ser
    
    # Check Zigbee connection
    if not ser or not ser.is_open:
        return JSONResponse(
            {"success": False, "error": "Zigbee connection not available"}, 
            status_code=500
        )

    # Process each correction
    results = []
    success_count = 0
    
    for correction in payload.corrections:
        success = send_to_zigbee(
            correction.gun_id,
            correction.x,
            correction.y,
            correction.z
        )
        
        if success:
            success_count += 1
            results.append({
                "gun_id": correction.gun_id,
                "status": "sent",
                "message": f"Correction sent: X={correction.x}°, Y={correction.y}°, Z={correction.z}°"
            })
        else:
            results.append({
                "gun_id": correction.gun_id,
                "status": "failed",
                "error": "Failed to send to Zigbee"
            })
    
    return {
        "success": success_count > 0,
        "total_corrections": len(payload.corrections),
        "successful": success_count,
        "failed": len(payload.corrections) - success_count,
        "results": results
    }

# ---------------------------------------------------------------------
# Health Check Endpoint
# ---------------------------------------------------------------------
@app.get("/api/health")
async def health_check():
    """Check if server and Zigbee connection are working"""
    global ser
    zigbee_status = "connected" if (ser and ser.is_open) else "disconnected"
    
    return {
        "status": "online",
        "zigbee_status": zigbee_status,
        "port": ZIGBEE_PORT,
        "baud_rate": ZIGBEE_BAUD_RATE,
        "current_headings": soldier_headings
    }

# ---------------------------------------------------------------------
# WebSocket Connection Manager
# ---------------------------------------------------------------------
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        print(f"🔗 Client connected: {websocket.client.host}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        print("🔌 Client disconnected.")

    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)

manager = ConnectionManager()

# ---------------------------------------------------------------------
# WebSocket Endpoint for Soldier Simulation
# ---------------------------------------------------------------------
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket for real-time soldier position updates using received headings"""
    await manager.connect(websocket)

    try:
        while True:
            for soldier in SOLDIERS:
                sid = soldier["soldier_id"]

                # Get the latest heading from received Zigbee data
                with heading_lock:
                    heading = soldier_headings.get(sid, 0.0)

                # Build message
                msg = {
                    "soldier_id": sid,
                    "lat": soldier["lat"],
                    "lon": soldier["lon"],
                    "heading": round(heading, 2),
                    "roll": 0,
                    "pitch": 0,
                    "yaw": 0
                }
                
                await manager.send_personal_message(json.dumps(msg), websocket)

            await asyncio.sleep(SEND_INTERVAL)

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        print(f"❌ WebSocket Error: {e}")
        manager.disconnect(websocket)

# ---------------------------------------------------------------------
# Main Entry Point
# ---------------------------------------------------------------------
if __name__ == "__main__":
    print("=" * 70)
    print("🎯 ZIGBEE GUN CORRECTION SYSTEM")
    print("=" * 70)
    print(f"📡 WebSocket endpoint: ws://localhost:{PORT}/ws")
    print(f"🔧 API endpoint: POST http://{HOST}:{PORT}/api/zigbee-override")
    print(f"❤️  Health check: GET http://{HOST}:{PORT}/api/health")
    print(f"📶 Zigbee Port: {ZIGBEE_PORT} @ {ZIGBEE_BAUD_RATE} baud")
    print(f"📍 Expected Zigbee format: 'gun_id heading' e.g., '1 145.0'")
    print("=" * 70)
    
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")