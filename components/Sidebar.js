// components/Sidebar.js
import React, { useState, useMemo } from "react";

/**
 * @param {Array} soldiers 
 * @param {string|null} selectedSoldierId 
 * @param {Function} onSelectSoldier 
 */
export default function Sidebar({
  soldiers,
  selectedSoldierId,
  onSelectSoldier,
}) {
  
  const [expandedTeams, setExpandedTeams] = useState({});

  // Group soldiers by team
  const grouped = useMemo(() => {
    const groupMap = {};
    soldiers.forEach((s) => {
      const teamName = s.team || "Alpha"; // fallback if missing
      if (!groupMap[teamName]) groupMap[teamName] = [];
      groupMap[teamName].push(s);
    });
    return groupMap;
  }, [soldiers]);

  // Toggle expand/collapse for a team
  const toggleTeam = (teamName) => {
    setExpandedTeams((prev) => ({
      ...prev,
      [teamName]: !prev[teamName],
    }));
  };

  return (
    <aside style={styles.container}>
      <h2 style={styles.header}>TEAM </h2>

      {Object.keys(grouped).map((teamName) => {
        const isExpanded = expandedTeams[teamName] || false;
        const teamSoldiers = grouped[teamName];

        // Sort soldier list ascending by numeric soldier_id
        teamSoldiers.sort(
          (a, b) => parseInt(a.soldier_id) - parseInt(b.soldier_id)
        );

        return (
          <div key={teamName} style={styles.teamSection}>
            <div
              style={styles.teamHeader}
              onClick={() => toggleTeam(teamName)}
            >
              <span>{teamName.toUpperCase()}</span>
              <span style={styles.teamCount}>
                {isExpanded ? "▼" : "▶"} {teamSoldiers.length}
              </span>
            </div>
            {/* If expanded, show all soldiers under this team */}
            {isExpanded && (
              <div style={styles.soldierList}>
                {teamSoldiers.map((soldier) => (
                  <SoldierRow
                    key={soldier.soldier_id}
                    soldier={soldier}
                    isSelected={soldier.soldier_id === selectedSoldierId}
                    onSelectSoldier={onSelectSoldier}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </aside>
  );
}

function SoldierRow({ soldier, isSelected, onSelectSoldier }) {
  const { soldier_id, hit_status } = soldier;
  const statusColor = hit_status ? "#ff3333" : "#33ff33";

  const handleClick = () => {
    onSelectSoldier(soldier_id);
  };

  return (
    <div
      style={{
        ...styles.soldierRow,
        backgroundColor: isSelected ? "#333" : "transparent",
        borderColor: isSelected ? "#00ffff" : "transparent",
      }}
      onClick={handleClick}
    >
      <div style={styles.soldierLeft}>
        <span style={{ color: statusColor, marginRight: "0.5rem" }}>●</span>
        <span>{soldier_id}</span>
      </div>
      <div style={styles.soldierRight}>
        <span style={{ color: statusColor }}>
          {hit_status ? "HIT" : "ALIVE"}
        </span>
      </div>
    </div>
  );
}

const styles = {
  container: {
    width: "100%",
    height: "100%",
    backgroundColor: "#0a0a0a",
    color: "#fff",
    padding: "1rem",
    fontFamily: "'Orbitron', sans-serif",
    border: "3px double #00ffff",
    borderRadius: "8px",
    boxSizing: "border-box",
    overflowY: "auto",
  },
  header: {
    textAlign: "center",
    margin: 0,
    marginBottom: "1rem",
    fontSize: "1.4rem",
    letterSpacing: "2px",
    color: "#00ffff",
  },
  teamSection: {
    marginBottom: "1rem",
    border: "1px dashed #555",
    borderRadius: "4px",
    padding: "0.3rem",
  },
  teamHeader: {
    display: "flex",
    justifyContent: "space-between",
    cursor: "pointer",
    padding: "0.3rem 0.6rem",
    backgroundColor: "#111",
    borderRadius: "4px",
  },
  teamCount: {
    color: "#aaa",
  },
  soldierList: {
    marginTop: "0.5rem",
  },
  soldierRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    cursor: "pointer",
    padding: "0.4rem 0.6rem",
    margin: "0.2rem 0",
    border: "1px solid transparent",
    borderRadius: "4px",
    transition: "all 0.2s ease",
  },
  soldierLeft: {
    display: "flex",
    alignItems: "center",
  },
  soldierRight: {
    fontSize: "0.9rem",
  },
};
