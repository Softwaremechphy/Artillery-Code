

import dynamic from "next/dynamic";
import { useEffect, useState, useRef } from "react";
import styles from "../styles/rtm.module.css";

import Keyboard from "react-simple-keyboard";
import "react-simple-keyboard/build/css/index.css";

// import Sidebar from "../components/Sidebar";
// import KillFeed from "../components/KillFeed";
// import StatsTable from "../components/StatsTable";

import { WS_CONFIG } from "../config";
import Link from "next/link";

// Dynamically import Leaflet-based MapSection to avoid SSR issues
const MapSection = dynamic(() => import("../components/MapSection"), {
  ssr: false, // IMPORTANT
});

export default function RealTimeMonitoring() {
  const [soldiers, setSoldiers] = useState([]);
  const [selectedGunId, setSelectedGunId] = useState(null);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [corrections, setCorrections] = useState([
    { gun_id: "", x: "", y: "", z: "" },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // 🔥 VIRTUAL KEYBOARD — ADDED CODE (START)
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [activeInputIndex, setActiveInputIndex] = useState(null);
  const keyboardRef = useRef(null);
  // 🔥 VIRTUAL KEYBOARD — ADDED CODE (END)

  useEffect(() => {
    // Connect to WebSocket for soldier data
    const ws = new WebSocket(WS_CONFIG.getSoldierWsUrl());

    ws.onmessage = (message) => {
      try {
        const data = JSON.parse(message.data);

        setSoldiers((prev) => {
          const filtered = prev.filter(
            (s) => s.soldier_id !== data.soldier_id
          );
          return [
            ...filtered,
            { ...data, lastUpdate: new Date().toISOString() },
          ];
        });
      } catch (error) {
        console.error("Error parsing soldier data:", error);
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  // 🔥 VIRTUAL KEYBOARD — CLICK OUTSIDE TO HIDE (START)
  useEffect(() => {
    if (!showKeyboard) return;

    const handleClickOutside = (event) => {
      const target = event.target;

      const isGunInput = target.closest('[data-gun-input="true"]');
      const isKeyboard =
        keyboardRef.current && keyboardRef.current.contains(target);

      // If click is NOT on a Gun ID input and NOT on the keyboard -> hide it
      if (!isGunInput && !isKeyboard) {
        setShowKeyboard(false);
        setActiveInputIndex(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showKeyboard]);
  // 🔥 VIRTUAL KEYBOARD — CLICK OUTSIDE TO HIDE (END)

  const handleSelectGun = (gunId) => {
    setSelectedGunId((prevId) => (prevId === gunId ? null : gunId));
  };

  const handleAddCorrection = () => {
    setCorrections([...corrections, { gun_id: "", x: "", y: "", z: "" }]);
  };

  const handleRemoveCorrection = (index) => {
    const newCorrections = corrections.filter((_, i) => i !== index);
    setCorrections(
      newCorrections.length
        ? newCorrections
        : [{ gun_id: "", x: "", y: "", z: "" }]
    );
  };

  const handleCorrectionChange = (index, field, value) => {
    const newCorrections = [...corrections];
    newCorrections[index][field] = value;
    setCorrections(newCorrections);
  };

  const handleQuickFill = (index) => {
    if (selectedGunId) {
      const newCorrections = [...corrections];
      newCorrections[index].gun_id = selectedGunId;
      setCorrections(newCorrections);
    }
  };

  const handleClearAll = () => {
    setCorrections([{ gun_id: "", x: "", y: "", z: "" }]);
  };

  // 🔥 VIRTUAL KEYBOARD — HANDLERS (START)
  const onKeyboardInput = (input) => {
    if (activeInputIndex === null) return;
    handleCorrectionChange(activeInputIndex, "gun_id", input);
  };

  const onKeyPress = (button) => {
    if (activeInputIndex === null) return;

    if (button === "{bksp}") {
      const current = corrections[activeInputIndex].gun_id || "";
      handleCorrectionChange(
        activeInputIndex,
        "gun_id",
        current.slice(0, -1)
      );
    }

    if (button === "{space}") {
      const current = corrections[activeInputIndex].gun_id || "";
      handleCorrectionChange(activeInputIndex, "gun_id", current + " ");
    }
  };
  // 🔥 VIRTUAL KEYBOARD — HANDLERS (END)

  const handleSubmitCorrections = async () => {
    // Filter valid corrections
    const validCorrections = corrections.filter(
      (c) => c.gun_id && (c.x !== "" || c.y !== "" || c.z !== "")
    );

    if (validCorrections.length === 0) {
      setErrorMessage("Please enter at least one valid correction");
      setShowError(true);
      setTimeout(() => setShowError(false), 3000);
      return;
    }

    // Convert string values to numbers
    const formattedCorrections = validCorrections.map((c) => ({
      gun_id: c.gun_id,
      x: parseFloat(c.x) || 0,
      y: parseFloat(c.y) || 0,
      z: parseFloat(c.z) || 0,
    }));

    setIsSubmitting(true);

    const apiUrl = `/api/zigbee-override`;
    console.log("🔍 Attempting to connect to:", apiUrl);
    console.log(
      "📦 Payload:",
      JSON.stringify({ corrections: formattedCorrections }, null, 2)
    );

    try {
      // Send to Python FastAPI server
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ corrections: formattedCorrections }),
        mode: "cors", // Explicitly set CORS mode
      });

      console.log("📡 Response status:", response.status);
      console.log("📡 Response ok:", response.ok);

      const result = await response.json();
      console.log("📡 Response data:", result);

      if (response.ok && result.success) {
        console.log("✅ Corrections sent successfully:", result);
        setShowSuccess(true);
        setTimeout(() => {
          setShowSuccess(false);
          setShowModal(false);
          setCorrections([{ gun_id: "", x: "", y: "", z: "" }]);
        }, 2000);
      } else {
        console.error("❌ Failed to send corrections:", result);
        setErrorMessage(result.error || "Failed to send corrections");
        setShowError(true);
        setTimeout(() => setShowError(false), 3000);
      }
    } catch (error) {
      console.error("❌ Error sending corrections:", error);
      console.error("❌ Error name:", error.name);
      console.error("❌ Error message:", error.message);
      console.error("❌ API URL was:", apiUrl);
      setErrorMessage(
        `Cannot connect to server at ${apiUrl}. Check Python server is running.`
      );
      setShowError(true);
      setTimeout(() => setShowError(false), 5000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.simulationPage}>
      <Link href="/" className={styles.endSessionButton}>
        End Session
      </Link>

      <div className={styles.container}>
        {/* LEFT SECTION REMOVED */}

        <div className={styles.rightContainer}>
          <div className={styles.mapContainer}>
            <MapSection
              soldiers={soldiers}
              selectedSoldierId={selectedGunId}
            />
          </div>

          {/* BOTTOM SECTION REMOVED */}
        </div>
      </div>

      {/* Floating Correction Button */}
      <button
        onClick={() => setShowModal(true)}
        style={{
          position: "fixed",
          bottom: "30px",
          right: "30px",
          width: "60px",
          height: "60px",
          borderRadius: "50%",
          backgroundColor: "#ff6b35",
          color: "white",
          border: "none",
          fontSize: "24px",
          cursor: "pointer",
          boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.3s ease",
        }}
        onMouseEnter={(e) => {
          e.target.style.transform = "scale(1.1)";
          e.target.style.backgroundColor = "#ff8555";
        }}
        onMouseLeave={(e) => {
          e.target.style.transform = "scale(1)";
          e.target.style.backgroundColor = "#ff6b35";
        }}
        title="Gun Position Corrections"
      >
        ⚙️
      </button>

      {/* Modal */}
      {showModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            backgroundColor: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 2000,
            backdropFilter: "blur(4px)",
            animation: "fadeIn 0.2s ease",
          }}
          onClick={() => setShowModal(false)}
        >
          <div
            style={{
              backgroundColor: "#1e1e2e",
              borderRadius: "12px",
              padding: "30px",
              maxWidth: "700px",
              width: "90%",
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
              border: "1px solid #3a3a4e",
              animation: "slideUp 0.3s ease",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
                borderBottom: "2px solid #ff6b35",
                paddingBottom: "15px",
              }}
            >
              <h2
                style={{
                  color: "#fff",
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <span style={{ fontSize: "24px" }}>🎯</span>
                Gun Position Corrections
              </h2>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  color: "#aaa",
                  fontSize: "24px",
                  cursor: "pointer",
                  padding: "0",
                  width: "30px",
                  height: "30px",
                }}
              >
                ×
              </button>
            </div>

            {/* Info Banner */}
            <div
              style={{
                backgroundColor: "#2a2a3e",
                padding: "12px 15px",
                borderRadius: "6px",
                marginBottom: "20px",
                border: "1px solid #3a3a4e",
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <span style={{ fontSize: "18px" }}>ℹ️</span>
              <span style={{ color: "#aaa", fontSize: "14px" }}>
                Enter angular corrections in degrees. Positive values rotate
                clockwise/upward.
                {selectedGunId && (
                  <span style={{ color: "#ff6b35", marginLeft: "5px" }}>
                    Selected Gun: {selectedGunId}
                  </span>
                )}
              </span>
            </div>

            {/* Corrections List */}
            <div style={{ marginBottom: "20px" }}>
              {corrections.map((correction, index) => (
                <div
                  key={index}
                  style={{
                    backgroundColor: "#2a2a3e",
                    padding: "20px",
                    borderRadius: "8px",
                    marginBottom: "15px",
                    border: "1px solid #3a3a4e",
                    transition: "all 0.2s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "#ff6b35";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "#3a3a4e";
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "15px",
                    }}
                  >
                    <h4
                      style={{
                        color: "#ff6b35",
                        margin: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <span
                        style={{
                          backgroundColor: "#ff6b35",
                          color: "white",
                          borderRadius: "50%",
                          width: "24px",
                          height: "24px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "12px",
                          fontWeight: "bold",
                        }}
                      >
                        {index + 1}
                      </span>
                      Entry {index + 1}
                    </h4>
                    <div style={{ display: "flex", gap: "8px" }}>
                      {selectedGunId && (
                        <button
                          onClick={() => handleQuickFill(index)}
                          style={{
                            backgroundColor: "#4a4a6e",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            padding: "5px 12px",
                            cursor: "pointer",
                            fontSize: "12px",
                          }}
                          title="Use selected gun"
                        >
                          📌 Quick Fill
                        </button>
                      )}
                      {corrections.length > 1 && (
                        <button
                          onClick={() => handleRemoveCorrection(index)}
                          style={{
                            backgroundColor: "#ff4444",
                            color: "white",
                            border: "none",
                            borderRadius: "4px",
                            padding: "5px 12px",
                            cursor: "pointer",
                            fontSize: "12px",
                          }}
                        >
                          🗑️ Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        color: "#ada8a8ff",
                        display: "block",
                        marginBottom: "6px",
                        fontSize: "13px",
                        fontWeight: "500",
                      }}
                    >
                      🎯 Gun ID *
                    </label>
                    <input
                      type="text"
                      value={correction.gun_id}
                      data-gun-input="true" // 🔥 VIRTUAL KEYBOARD TARGET
                      onChange={(e) =>
                        handleCorrectionChange(
                          index,
                          "gun_id",
                          e.target.value
                        )
                      }
                      onFocus={(e) => {
                        // 🔥 VIRTUAL KEYBOARD — SHOW ON FOCUS
                        setActiveInputIndex(index);
                        setShowKeyboard(true);
                        e.target.style.borderColor = "#ff6b35";
                      }}
                      onBlur={(e) => {
                        // keep border behavior same as before
                        e.target.style.borderColor = "#444";
                      }}
                      placeholder="e.g., GUN001, ARTILLERY-01"
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        backgroundColor: "#1e1e2e",
                        border: "1px solid #444",
                        borderRadius: "6px",
                        color: "#fff",
                        fontSize: "14px",
                        outline: "none",
                        transition: "border-color 0.2s",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <label
                        style={{
                          color: "#aaa",
                          display: "block",
                          marginBottom: "6px",
                          fontSize: "13px",
                          fontWeight: "500",
                        }}
                      >
                        ↔️ X Axis (°)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={correction.x}
                        onChange={(e) =>
                          handleCorrectionChange(index, "x", e.target.value)
                        }
                        placeholder="±0.00°"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          backgroundColor: "#1e1e2e",
                          //border: "1px solid "#a11515ff",
                          //borderRadius: "6px",
                          color: "#fff",
                          fontSize: "14px",
                          outline: "none",
                          transition: "border-color 0.2s",
                        }}
                        onFocus={(e) =>
                          (e.target.style.borderColor = "#ff6b35")
                        }
                        onBlur={(e) => (e.target.style.borderColor = "#444")}
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          color: "#aaa",
                          display: "block",
                          marginBottom: "6px",
                          fontSize: "13px",
                          fontWeight: "500",
                        }}
                      >
                        ↕️ Y Axis (°)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={correction.y}
                        onChange={(e) =>
                          handleCorrectionChange(index, "y", e.target.value)
                        }
                        placeholder="±0.00°"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          backgroundColor: "#1e1e2e",
                          border: "1px solid #444",
                          borderRadius: "6px",
                          color: "#fff",
                          fontSize: "14px",
                          outline: "none",
                          transition: "border-color 0.2s",
                        }}
                        onFocus={(e) =>
                          (e.target.style.borderColor = "#ff6b35")
                        }
                        onBlur={(e) => (e.target.style.borderColor = "#444")}
                      />
                    </div>
                    <div>
                      <label
                        style={{
                          color: "#aaa",
                          display: "block",
                          marginBottom: "6px",
                          fontSize: "13px",
                          fontWeight: "500",
                        }}
                      >
                        ⬆️ Z Axis (°)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={correction.z}
                        onChange={(e) =>
                          handleCorrectionChange(index, "z", e.target.value)
                        }
                        placeholder="±0.00°"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          backgroundColor: "#1e1e2e",
                          border: "1px solid #444",
                          borderRadius: "6px",
                          color: "#fff",
                          fontSize: "14px",
                          outline: "none",
                          transition: "border-color 0.2s",
                        }}
                        onFocus={(e) =>
                          (e.target.style.borderColor = "#ff6b35")
                        }
                        onBlur={(e) => (e.target.style.borderColor = "#444")}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div
              style={{ display: "flex", gap: "10px", marginBottom: "15px" }}
            >
              <button
                onClick={handleAddCorrection}
                style={{
                  flex: 1,
                  padding: "12px",
                  backgroundColor: "#4a4a6e",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: "500",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#5a5a7e";
                  e.target.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#4a4a6e";
                  e.target.style.transform = "translateY(0)";
                }}
              >
                ➕ Add Another
              </button>
              <button
                onClick={handleClearAll}
                style={{
                  flex: 1,
                  padding: "12px",
                  backgroundColor: "#555",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: "500",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#666";
                  e.target.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#555";
                  e.target.style.transform = "translateY(0)";
                }}
              >
                🔄 Clear All
              </button>
            </div>

            {/* Submit/Cancel Buttons */}
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={handleSubmitCorrections}
                disabled={isSubmitting}
                style={{
                  flex: 1,
                  padding: "14px",
                  backgroundColor: isSubmitting ? "#888" : "#ff6b35",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: isSubmitting ? "not-allowed" : "pointer",
                  fontWeight: "bold",
                  fontSize: "15px",
                  transition: "all 0.2s",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                }}
                onMouseEnter={(e) => {
                  if (!isSubmitting) {
                    e.target.style.backgroundColor = "#ff8555";
                    e.target.style.transform = "translateY(-2px)";
                    e.target.style.boxShadow =
                      "0 4px 12px rgba(255, 107, 53, 0.4)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSubmitting) {
                    e.target.style.backgroundColor = "#ff6b35";
                    e.target.style.transform = "translateY(0)";
                    e.target.style.boxShadow = "none";
                  }
                }}
              >
                {isSubmitting ? "📡 Sending..." : "🚀 Send Corrections"}
              </button>
              <button
                onClick={() => {
                  setShowModal(false);
                  setCorrections([{ gun_id: "", x: "", y: "", z: "" }]);
                }}
                disabled={isSubmitting}
                style={{
                  flex: 1,
                  padding: "14px",
                  backgroundColor: "#555",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: isSubmitting ? "not-allowed" : "pointer",
                  fontWeight: "500",
                  fontSize: "15px",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  if (!isSubmitting) {
                    e.target.style.backgroundColor = "#666";
                    e.target.style.transform = "translateY(-1px)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSubmitting) {
                    e.target.style.backgroundColor = "#555";
                    e.target.style.transform = "translateY(0)";
                  }
                }}
              >
                ❌ Cancel
              </button>
            </div>

            {/* Statistics Footer */}
            <div
              style={{
                marginTop: "20px",
                padding: "12px",
                backgroundColor: "#2a2a3e",
                borderRadius: "6px",
                display: "flex",
                justifyContent: "space-around",
                fontSize: "13px",
                color: "#aaa",
              }}
            >
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    color: "#ff6b35",
                    fontWeight: "bold",
                    fontSize: "18px",
                  }}
                >
                  {corrections.length}
                </div>
                <div>Total Entries</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    color: "#4a9eff",
                    fontWeight: "bold",
                    fontSize: "18px",
                  }}
                >
                  {corrections.filter((c) => c.gun_id).length}
                </div>
                <div>With Gun ID</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    color: "#4ade80",
                    fontWeight: "bold",
                    fontSize: "18px",
                  }}
                >
                  {corrections.filter((c) => c.x || c.y || c.z).length}
                </div>
                <div>With Corrections</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success Toast */}
      {showSuccess && (
        <div
          style={{
            position: "fixed",
            top: "20px",
            right: "20px",
            backgroundColor: "#4ade80",
            color: "white",
            padding: "16px 24px",
            borderRadius: "8px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            zIndex: 3000,
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontWeight: "500",
            animation: "slideInRight 0.3s ease",
          }}
        >
          <span style={{ fontSize: "24px" }}>✅</span>
          Corrections sent successfully!
        </div>
      )}

      {/* Error Toast */}
      {showError && (
        <div
          style={{
            position: "fixed",
            top: "20px",
            right: "20px",
            backgroundColor: "#ff4444",
            color: "white",
            padding: "16px 24px",
            borderRadius: "8px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            zIndex: 3000,
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontWeight: "500",
            animation: "slideInRight 0.3s ease",
          }}
        >
          <span style={{ fontSize: "24px" }}>❌</span>
          {errorMessage}
        </div>
      )}

      {/* 🔥 VIRTUAL KEYBOARD — ADDED CODE (START) */}
      {showKeyboard && (
        <div
          ref={keyboardRef}
          style={{
            position: "fixed",
            bottom: 0,
            left: 0,
            width: "100%",
            backgroundColor: "#1e1e2e",
            padding: "10px 0",
            borderTop: "2px solid #ff6b35",
            zIndex: 4000,
          }}
        >
          <Keyboard
            onChange={onKeyboardInput}
            onKeyPress={onKeyPress}
            layout={{
              default: [
                "A B C D E F G H I J",
                "K L M N O P Q R S T",
                "U V W X Y Z",
                "0 1 2 3 4 5 6 7 8 9",
                "{space} {bksp}",
                ". -",
              ],
            }}
            display={{
              "{bksp}": "⌫",
              "{space}": "SPACE",
            }}
            theme="hg-theme-default dark-theme"
          />
        </div>
      )}
      {/* 🔥 VIRTUAL KEYBOARD — ADDED CODE (END) */}

      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(100px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        /* 🔥 VIRTUAL KEYBOARD THEME EXTRA STYLES */
        :global(.dark-theme) {
          background: #1e1e2e !important;
          color: white !important;
        }
        :global(.hg-button) {
          background: #2a2a3e !important;
          color: #fff !important;
          border: 1px solid #444 !important;
        }
        :global(.hg-button:active) {
          background: #ff6b35 !important;
        }
      `}</style>
    </div>
  );
}
