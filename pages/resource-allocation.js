import { useState } from "react";
import { useGlobalContext } from "../context/GlobalContext";
import { useRouter } from "next/router";
import "../styles/resource-allocation.css";

const MAX_SOLDIERS = 14;
const ROLES = ["Assault", "Sniper", "Medic", "Engineer"];
const WEAPONS = ["Rifle", "Shotgun", "Pistol", "Sniper Rifle"];
const PROTECTIONS = ["Type 1", "Type 2", "Type 3"];
const EQUIPMENT = ["Radio", "Medical Kit", "Communicational", "Miscellaneous"];

const createEmptySoldier = () => ({
  id: Date.now(), // Add unique id for each soldier
  name: "",
  soldier_id: "",
  weapon_id: "",
  vest_id: "",
  role: "",
  weapon: "",
  protection: "",
  equipment: ""
});

export default function ResourceAllocation() {
  const router = useRouter();
  const { setResourceAllocation } = useGlobalContext();
  const [teams, setTeams] = useState([
    { force: "Blue_Force", teamName: "Alpha", soldiers: [createEmptySoldier()] },
    { force: "Blue_Force", teamName: "Bravo", soldiers: [createEmptySoldier()] },
    { force: "Red_Force", teamName: "Alpha", soldiers: [createEmptySoldier()] },
    { force: "Red_Force", teamName: "Bravo", soldiers: [createEmptySoldier()] },
  ]);
  const [previewData, setPreviewData] = useState(null);

  const renderSoldier = (teamIndex, soldier) => {
    const teamName = teams[teamIndex].teamName;
    
    return (
      <div className="soldier" key={soldier.id}>
        <select
          value={soldier.name}
          onChange={(e) => {
            const updatedTeams = [...teams];
            const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
            updateSoldier(teamIndex, soldierIndex, "name", e.target.value);
          }}
        >
          <option value="">Select Soldier</option>
          {Array.from({ length: MAX_SOLDIERS }, (_, i) => (
            <option key={i} value={`${teamName}_${i + 1}`}>
              {`${teamName.toUpperCase()} ${i + 1}`}
            </option>
          ))}
        </select>
        <div className="soldier-details">
          <input
            type="text"
            placeholder="Soldier ID"
            value={soldier.soldier_id}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "soldier_id", e.target.value);
            }}
          />
          <input
            type="text"
            placeholder="Weapon ID"
            value={soldier.weapon_id}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "weapon_id", e.target.value);
            }}
          />
          <input
            type="text"
            placeholder="Vest ID"
            value={soldier.vest_id}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "vest_id", e.target.value);
            }}
          />
        </div>
        <div className="soldier-details">
          <select
            value={soldier.role}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "role", e.target.value);
            }}
          >
            <option value="">Designated Role</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
          <select
            value={soldier.weapon}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "weapon", e.target.value);
            }}
          >
            <option value="">Weapon</option>
            {WEAPONS.map((weapon) => (
              <option key={weapon} value={weapon}>
                {weapon}
              </option>
            ))}
          </select>
          <select
            value={soldier.protection}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "protection", e.target.value);
            }}
          >
            <option value="">Ballistic Protection</option>
            {PROTECTIONS.map((protection) => (
              <option key={protection} value={protection}>
                {protection}
              </option>
            ))}
          </select>
          <select
            value={soldier.equipment}
            onChange={(e) => {
              const updatedTeams = [...teams];
              const soldierIndex = updatedTeams[teamIndex].soldiers.findIndex(s => s.id === soldier.id);
              updateSoldier(teamIndex, soldierIndex, "equipment", e.target.value);
            }}
          >
            <option value="">Additional Equipment</option>
            {EQUIPMENT.map((equip) => (
              <option key={equip} value={equip}>
                {equip}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  };

  const updateTeamProperty = (teamIndex, property, value) => {
    const updatedTeams = [...teams];
    updatedTeams[teamIndex][property] = value;
    setTeams(updatedTeams);
  };

  const updateSoldier = (teamIndex, soldierIndex, field, value) => {
    const updatedTeams = [...teams];
    updatedTeams[teamIndex].soldiers[soldierIndex] = {
      ...updatedTeams[teamIndex].soldiers[soldierIndex],
      [field]: value,
    };
    setTeams(updatedTeams);
  };

  const addSoldier = (teamIndex) => {
    const updatedTeams = [...teams];
    if (updatedTeams[teamIndex].soldiers.length < MAX_SOLDIERS) {
      // Create a completely new soldier with a unique ID
      const newSoldier = createEmptySoldier();
      updatedTeams[teamIndex].soldiers.push(newSoldier);
      setTeams(updatedTeams);
    }
  };

  const handleSaveAndContinue = () => {
    const validTeams = teams.map(team => ({
      ...team,
      soldiers: team.soldiers.filter(soldier => 
        soldier.soldier_id && soldier.weapon_id && soldier.vest_id && soldier.role
      )
    }));
    setPreviewData(validTeams);
  };

  const handleConfirm = () => {
    const formattedData = teams.reduce((acc, team) => {
      if (!acc[team.force]) {
        acc[team.force] = {};
      }
      const validSoldiers = team.soldiers.filter(soldier => 
        soldier.soldier_id && soldier.weapon_id && soldier.vest_id && soldier.role
      );
      
      acc[team.force][team.teamName] = {
        soldiers: validSoldiers.map(soldier => ({
          soldier_id: soldier.soldier_id,
          weapon_id: soldier.weapon_id,
          vest_id: soldier.vest_id,
          role: soldier.role,
          equipment: soldier.equipment || "Unknown"
        }))
      };
      return acc;
    }, {});

    setResourceAllocation(formattedData);
    router.push("/synchronization");
  };

  return (
    <div className="container">
      <h1>Resource Allocation</h1>

      {!previewData && (
        <div id="teams">
          {teams.map((team, teamIndex) => (
            <div key={teamIndex} className="team">
              <div className="select-row">
                <select
                  value={team.force}
                  onChange={(e) =>
                    updateTeamProperty(teamIndex, "force", e.target.value)
                  }
                >
                  <option value="blue_force">Blue Force</option>
                  <option value="red_force">Red Force</option>
                </select>
                <select
                  value={team.teamName}
                  onChange={(e) =>
                    updateTeamProperty(teamIndex, "teamName", e.target.value)
                  }
                >
                  <option value="alpha">Alpha</option>
                  <option value="bravo">Bravo</option>
                </select>
              </div>
              <h2>{`${team.force.replace("_", " ")} - ${team.teamName} Team`}</h2>
              <div className="progress-bar">
                <div
                  className="progress"
                  style={{
                    width: `${(team.soldiers.length / MAX_SOLDIERS) * 100}%`,
                  }}
                ></div>
              </div>
              <p>Soldiers added: {team.soldiers.length} / {MAX_SOLDIERS}</p>
              {team.soldiers.map((soldier) =>
                renderSoldier(teamIndex, soldier)
              )}
              {team.soldiers.length < MAX_SOLDIERS && (
                <button onClick={() => addSoldier(teamIndex)}>Add Soldier</button>
              )}
            </div>
          ))}
          <button className="save-button" onClick={handleSaveAndContinue}>
            Save and Continue
          </button>
        </div>
      )}

      {previewData && (
        <div id="preview">
          <h2>Preview</h2>
          <table>
            <thead>
              <tr>
                <th>Force</th>
                <th>Team</th>
                <th>Soldier ID</th>
                <th>Weapon ID</th>
                <th>Vest ID</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {previewData.map((team, teamIndex) =>
                team.soldiers.map((soldier, soldierIndex) => (
                  <tr key={`${teamIndex}-${soldierIndex}`}>
                    <td>{team.force.replace("_", " ")}</td>
                    <td>{team.teamName}</td>
                    <td>{soldier.soldier_id}</td>
                    <td>{soldier.weapon_id}</td>
                    <td>{soldier.vest_id}</td>
                    <td>{soldier.role}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <button onClick={() => setPreviewData(null)}>Edit</button>
          <button onClick={handleConfirm}>Confirm</button>
        </div>
      )}
    </div>
  );
}