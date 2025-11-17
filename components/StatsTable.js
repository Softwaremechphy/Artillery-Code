import { useEffect, useState } from "react";
import styles from "../styles/rtm.smodule.css";
import { WS_CONFIG } from "../config";



const StatsTable = () => {
  const [stats, setStats] = useState({ team_red: {}, team_blue: {} });

  useEffect(() => {
    const ws = new WebSocket(WS_CONFIG.getStatsWsUrl());
    ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      // Only update stats if the message has team_red and team_blue
      if (data.team_red && data.team_blue) {
        setStats(data);
      }
      // Optionally log other messages
      else {
        console.log("Received non-stats message:", data);
      }
    };
    return () => ws.close();
  }, []);

  return (
    <div className="summary-card" id="statsCard">
      <h2>Statistical Summary</h2>
      <div className="stats-table-wrapper">
        <table id="statsTable">
          <thead>
            <tr>
              <th>Team</th>
              <th>Killed</th>
              <th>Fired</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Red Team</td>
              <td>{stats.team_red?.bullets_fired || 0}</td>
              <td>{stats.team_red?.total_killed || 0}</td>
            </tr>
            <tr>
              <td>Blue Team</td>
              <td>{stats.team_blue?.bullets_fired || 0}</td>
              <td>{stats.team_blue?.total_killed || 0}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StatsTable;