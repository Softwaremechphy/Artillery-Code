import serial
import threading
 
# Change COM port as needed
PORT = "COM14"
BAUD_RATE = 9600
 
def read_from_xbee(ser):
    """ Continuously read messages from XBee """
    while True:
        try:
            if ser.in_waiting > 0:
                msg = ser.readline().decode('utf-8', errors='ignore').strip()
                if msg:
                    print(f"\n📩 Received: {msg}")
                    print("> ", end="", flush=True)
        except Exception as e:
            print(f"\n[Error reading serial]: {e}")
            break
 
def main():
    ser = serial.Serial(PORT, BAUD_RATE, timeout=1)
    print(f"Connected to XBee on {PORT} at {BAUD_RATE} baud.")
    print("Type messages and press Enter to send.\n")
 
    # Start background reading thread
    threading.Thread(target=read_from_xbee, args=(ser,), daemon=True).start()
 
    # Send loop
    while True:
        try:
            msg = input("> ")
            if msg.lower() in ["exit", "quit"]:
                break
            ser.write((msg + "\n").encode('utf-8'))
        except KeyboardInterrupt:
            break
 
    ser.close()
    print("Disconnected.")
 
if __name__ == "__main__":
    main()