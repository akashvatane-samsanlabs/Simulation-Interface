import { useState, useEffect, useRef } from "react";
import "./App.css";

export default function App() {
  const [stats, setStats] = useState({
    currentFloor: 0,
    previousFloor: 0,
    direction: "↑",
    state: "idle", // idle | moving
    doors: "closed", // open | closed
  });

  const wsRef = useRef(null);

  useEffect(() => {
    const ws = new WebSocket("ws://localhost:8081");
    ws.onopen = () => console.log("[frontend] WS connected");

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      console.log("[frontend] Received:", msg);

      if (msg.type === "floorUpdate" || msg.type === "idle") {
        setStats({
          currentFloor: msg.currentFloor,
          previousFloor: msg.previousFloor ?? stats.previousFloor,
          direction: msg.direction ?? "↑",
          state: msg.state,
          doors: msg.doors,
        });
      }
    };

    wsRef.current = ws;
    return () => ws.close();
  }, []);

  const moveToFloor = (targetFloor) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (stats.state === "moving") {
      console.warn("[frontend] Lift is already moving");
      return;
    }

    console.log("[frontend] Sending moveToFloor:", targetFloor);
    wsRef.current.send(
      JSON.stringify({ type: "moveToFloor", targetFloor })
    );
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-900">
      <div className="UIcontainer">
        {/* Floor Display */}
        <div className="elevator-container">
          <div className="led-display">
            {stats.currentFloor} {stats.direction}
          </div>
          <div className="status-info">
            <div>Status: {stats.state}</div>
            <div>Doors: {stats.doors}</div>
            <div>Previous: {stats.previousFloor}</div>
          </div>

          {/* Floor Buttons */}
          <div className="button-grid">
            {[0, 1, 2, 3, 4, 5, 6].map((f) => (
              <button
                key={f}
                onClick={() => moveToFloor(f)}
                className="floor-btn"
                disabled={stats.state === "moving" || stats.doors === "open"}
              >
                {f}
              </button>
            ))}
            <button className="alarm-btn" disabled={stats.state === "moving"}>
              ALARM
            </button>
          </div>
        </div>

        {/* Call Panel */}
        <div className="call-panel">
          <button
            className="arrow-btn"
            // onClick={() => moveToFloor(0)}
            // disabled={stats.state === "moving"}
          >
            ↑
          </button>
          <button
            className="arrow-btn"
            // onClick={() => moveToFloor(6)}
            // disabled={stats.state === "moving"}
          >
            ↓
          </button>
        </div>

        {/* Lift Animation */}
        <div className="lift-box">
          <div className="lift-display">
            {stats.currentFloor} {stats.direction}
          </div>
          <div className="lift-doors">
            <div className={`door left-door ${stats.doors === "open" ? "open" : ""}`}></div>
            <div className={`door right-door ${stats.doors === "open" ? "open" : ""}`}></div>
          </div>
        </div>
      </div>
    </div>
  );
}
