import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { EspNodeId, EspNodeState, PacketVisual, PowerMode } from '../../types/simulation';
import { MONITOR_POSITION, PI_POSITION } from '../../simulation/useSimulationEngine';

interface NetworkLinks3DProps {
  nodes: EspNodeState[];
  piOnline: boolean;
  powerMode: PowerMode;
  packets: PacketVisual[];
}

const MovingPacket: React.FC<{ packet: PacketVisual }> = ({ packet }) => {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (!meshRef.current) return;
    const elapsed = Date.now() - packet.createdAt;
    const t = Math.min(1, elapsed / packet.durationMs);
    const pts = packet.points;
    if (pts.length < 2) return;

    const totalSegs = pts.length - 1;
    const scaled = t * totalSegs;
    const segIdx = Math.min(totalSegs - 1, Math.floor(scaled));
    const localT = scaled - segIdx;

    const a = pts[segIdx];
    const b = pts[segIdx + 1];
    const x = a[0] + (b[0] - a[0]) * localT;
    const y = 0.45 + Math.sin(t * Math.PI) * 0.45;
    const z = a[2] + (b[2] - a[2]) * localT;
    meshRef.current.position.set(x, y, z);
    meshRef.current.visible = t < 1;
  });

  const color =
    packet.kind === 'ack'
      ? '#10B981'
      : packet.kind === 'mesh'
        ? '#EA580C'
        : '#0EA5E9';

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[0.11, 16, 16]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
};

export const NetworkLinks3D: React.FC<NetworkLinks3DProps> = ({
  nodes,
  piOnline,
  powerMode,
  packets,
}) => {
  const isBlackout = powerMode === 'blackout';

  return (
    <group>
      {/* Dashed link from Raspberry Pi to Dashboard Monitor */}
      <Line
        points={[
          [PI_POSITION[0], 0.3, PI_POSITION[2]],
          [MONITOR_POSITION[0], 0.3, MONITOR_POSITION[2]],
        ]}
        color={piOnline && !isBlackout ? '#EA580C' : '#CBD5E1'}
        lineWidth={2}
        dashed
        dashSize={0.2}
        gapSize={0.14}
      />

      {/* Peer-to-peer ESP-NOW local beacon links when Pi/LAN is down */}
      {!piOnline && !isBlackout && (
        <>
          <Line
            points={[
              [nodes[0].position[0], 0.32, nodes[0].position[2]],
              [nodes[1].position[0], 0.32, nodes[1].position[2]],
            ]}
            color="#F59E0B"
            lineWidth={2.2}
            dashed
            dashSize={0.14}
            gapSize={0.12}
          />
          <Line
            points={[
              [nodes[1].position[0], 0.32, nodes[1].position[2]],
              [nodes[2].position[0], 0.32, nodes[2].position[2]],
            ]}
            color="#F59E0B"
            lineWidth={2.2}
            dashed
            dashSize={0.14}
            gapSize={0.12}
          />
          <Html
            position={[
              (nodes[0].position[0] + nodes[1].position[0]) / 2,
              0.65,
              (nodes[0].position[2] + nodes[1].position[2]) / 2,
            ]}
            center
            distanceFactor={10}
            zIndexRange={[10, 0]}
          >
            <div className="whitespace-nowrap rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 shadow">
              📡 ESP-NOW Cục bộ (Chờ Pi Online)
            </div>
          </Html>
        </>
      )}

      {/* Links from each ESP32 node */}
      {nodes.map((node) => {
        if (isBlackout) return null;

        if (node.activeRoute === 'direct') {
          return (
            <Line
              key={`link-${node.id}`}
              points={[
                [node.position[0], 0.3, node.position[2]],
                [PI_POSITION[0], 0.3, PI_POSITION[2]],
              ]}
              color="#0EA5E9"
              lineWidth={2}
              dashed
              dashSize={0.22}
              gapSize={0.15}
            />
          );
        }

        if (node.activeRoute.startsWith('mesh:')) {
          const relayId = node.activeRoute.split(':')[1] as EspNodeId;
          const relayNode = nodes.find((n) => n.id === relayId);
          if (!relayNode) return null;

          const midX = (node.position[0] + relayNode.position[0]) / 2;
          const midZ = (node.position[2] + relayNode.position[2]) / 2;

          return (
            <group key={`mesh-${node.id}`}>
              <Line
                points={[
                  [node.position[0], 0.34, node.position[2]],
                  [relayNode.position[0], 0.34, relayNode.position[2]],
                ]}
                color="#EA580C"
                lineWidth={3.2}
                dashed
                dashSize={0.18}
                gapSize={0.1}
              />
              <Html position={[midX, 0.65, midZ]} center distanceFactor={10} zIndexRange={[10, 0]}>
                <div className="whitespace-nowrap rounded-full border border-orange-400 bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 shadow">
                  ⚡ MESH RELAY
                </div>
              </Html>
            </group>
          );
        }

        // Offline: subtle red dashed line showing broken direct link
        return (
          <Line
            key={`off-${node.id}`}
            points={[
              [node.position[0], 0.28, node.position[2]],
              [PI_POSITION[0], 0.28, PI_POSITION[2]],
            ]}
            color="#EF4444"
            lineWidth={1.2}
            transparent
            opacity={0.25}
            dashed
            dashSize={0.15}
            gapSize={0.25}
          />
        );
      })}

      {/* Animated 3D Data / Mesh / ACK packets */}
      {!isBlackout && packets.map((pkt) => (
        <MovingPacket key={pkt.id} packet={pkt} />
      ))}
    </group>
  );
};
