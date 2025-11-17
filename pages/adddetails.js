import { useState } from "react";
import "../styles/add-details.css";
import Link from 'next/link';
 
export default function AddDetails() {
  const [activeInput, setActiveInput] = useState(null);
  const [popupMessage, setPopupMessage] = useState("");
  const [formData, setFormData] = useState({
    soldier: { name: "", id: "", unit: "" },
    vest: { number: "", id: "" }
  });

  const showInput = (id) => {
    setActiveInput(activeInput === id ? null : id);
  };

  const handleInputChange = (type, field, value) => {
    setFormData(prev => ({
      ...prev,
      [type]: { ...prev[type], [field]: value }
    }));
  };

  const updateDetails = async (type) => {
    try {
      const response = await fetch("/api/update-details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, data: formData[type] }),
      });

      if (response.ok) {
        setPopupMessage(`${type.charAt(0).toUpperCase() + type.slice(1)} details updated successfully!`);
        setFormData(prev => ({
          ...prev,
          [type]: Object.fromEntries(Object.keys(prev[type]).map(key => [key, ""]))
        }));
      } else {
        setPopupMessage(`Failed to update ${type}.`);
      }

      const popup = document.querySelector('.popup');
      popup.style.display = 'block';
      popup.classList.add('show');
      
      setTimeout(() => {
        popup.classList.remove('show');
        setTimeout(() => {
          popup.style.display = 'none';
          setPopupMessage("");
        }, 300);
      }, 3000);
    } catch (error) {
      console.error("Error updating details:", error);
      setPopupMessage("Error updating details. Please try again.");
    }
  };

  return (
    <div className="page-wrapper">
      <div className="navbar">
        <ul>
        <ul>
  <li>
    <Link href="/">
      <a>Home</a>
    </Link>
  </li>
  <li>
    <Link href="/resource-allocation">
      <a>Resource Allocation</a>
    </Link>
  </li>
  <li>
    <Link href="/map-overlay">
      <a>Map Overlay</a>
    </Link>
  </li>
  <li>
    <Link href="/real-time-monitoring">
      <a>Real Time Monitoring</a>
    </Link>
  </li>
  <li>
    <Link href="/previous-exercise">
      <a>View Previous Exercise</a>
    </Link>
  </li>
  <li>
    <Link href="/settings">
      <a>Settings</a>
    </Link>
  </li>
</ul> 
        </ul>
      </div>

      <div className="main-container">
        <div className="add-details-section">
          <h2>Add Details</h2>

          <div className="dropdown-container">
            <div className="dropdown">
              <button className="dropdown-btn" onClick={() => showInput("soldier")}>
                Soldier Data {activeInput === "soldier" ? "▼" : "▲"}
              </button>
            </div>
            <div className="dropdown">
              <button className="dropdown-btn" onClick={() => showInput("vest")}>
                Vest {activeInput === "vest" ? "▼" : "▲"}
              </button>
            </div>
          </div>

          <div className="scrollable-content">
            {activeInput === "soldier" && (
              <div className="input-section" style={{ display: 'block' }}>
                <h3>Soldier Details</h3>
                <div className="input-group">
                  <input
                    type="text"
                    placeholder="Soldier Name"
                    value={formData.soldier.name}
                    onChange={(e) => handleInputChange("soldier", "name", e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Soldier ID"
                    value={formData.soldier.id}
                    onChange={(e) => handleInputChange("soldier", "id", e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Unit"
                    value={formData.soldier.unit}
                    onChange={(e) => handleInputChange("soldier", "unit", e.target.value)}
                  />
                </div>
                <button className="update-btn" onClick={() => updateDetails("soldier")}>
                  Update
                </button>
              </div>
            )}

            {activeInput === "vest" && (
              <div className="input-section" style={{ display: 'block' }}>
                <h3>Vest Details</h3>
                <div className="input-group">
                  <input
                    type="text"
                    placeholder="Vest Number"
                    value={formData.vest.number}
                    onChange={(e) => handleInputChange("vest", "number", e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Vest ID"
                    value={formData.vest.id}
                    onChange={(e) => handleInputChange("vest", "id", e.target.value)}
                  />
                </div>
                <button className="update-btn" onClick={() => updateDetails("vest")}>
                  Update
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {popupMessage && <div className="popup">{popupMessage}</div>}
    </div>
  );
}