import serial
import threading

PORT = "COM15"          # Changed from "/dev/ttyUSB0" to "COM15" for Windows
BAUD_RATE = 9600

def read_from_xbee(ser):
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
    try:
        ser = serial.Serial(PORT, BAUD_RATE, timeout=1)
        print(f"Connected to XBee on {PORT} at {BAUD_RATE} baud.")
        print("Type messages and press Enter to send.\n")

        # Start background thread to read incoming messages
        threading.Thread(target=read_from_xbee, args=(ser,), daemon=True).start()

        while True:
            try:
                msg = input("> ")
                if msg.lower() in ["exit", "quit"]:
                    break
                ser.write((msg + "\n").encode('utf-8'))
            except KeyboardInterrupt:
                print("\nInterrupted by user.")
                break

    except serial.SerialException as e:
        print(f"[Error]: Could not open port {PORT}. Is the XBee connected? Details: {e}")
    except Exception as e:
        print(f"[Unexpected error]: {e}")
    finally:
        if 'ser' in locals() and ser.is_open:
            ser.close()
        print("Disconnected.")

if __name__ == "__main__":
    main()