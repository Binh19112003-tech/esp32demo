import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges, Html, Line } from '@react-three/drei';
import * as THREE from 'three';

interface RaspberryPi3DProps {
  position: [number, number, number];
  piOnline: boolean;
  dbCount: number;
  onTogglePi: () => void;
}

export const RaspberryPi3D: React.FC<RaspberryPi3DProps> = ({
  position,
  piOnline,
  dbCount,
  onTogglePi,
}) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fanRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ringRef.current) {
      const s = 1 + Math.sin(t * 2.5) * 0.05;
      ringRef.current.scale.set(s, s, 1);
    }
    if (fanRef.current && piOnline) {
      fanRef.current.rotation.y = t * 8;
    }
  });

  return (
    <group position={position}>
      {/* Floor signal rings */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[1.22, 1.3, 48]} />
        <meshBasicMaterial color={piOnline ? '#10B981' : '#EF4444'} transparent opacity={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[0.98, 1.03, 48]} />
        <meshBasicMaterial color={piOnline ? '#10B981' : '#EF4444'} transparent opacity={0.35} />
      </mesh>

      {/* Base rack plinth */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.0, 0.14, 1.5]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.55} />
        <Edges color="#1E293B" threshold={15} />
      </mesh>

      {/* Enterprise Server Rack Chassis (3U: 2U Existing Infra + 1U IoT VM/Docker Slice) */}
      <group position={[-0.22, 0.15, 0]}>
        {/* Main Rack Frame */}
        <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.28, 0.68, 0.94]} />
          <meshStandardMaterial color="#1E293B" metalness={0.35} roughness={0.45} />
          <Edges color="#0F172A" threshold={15} />
        </mesh>

        {/* Bottom 2U: Existing Enterprise HIS / Storage Blades */}
        {[0.14, 0.34].map((yPos, idx) => (
          <group key={idx} position={[0, yPos, 0]}>
            <mesh position={[0, 0, 0.02]} castShadow>
              <boxGeometry args={[1.18, 0.16, 0.94]} />
              <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.4} />
              <Edges color="#0F172A" threshold={15} />
            </mesh>
            {/* Front RAID Drive Bays */}
            {[-0.4, -0.2, 0, 0.2].map((xBay, bIdx) => (
              <mesh key={bIdx} position={[xBay, 0, 0.495]}>
                <boxGeometry args={[0.15, 0.1, 0.02]} />
                <meshStandardMaterial color="#0F172A" roughness={0.5} />
              </mesh>
            ))}
            {/* Drive Activity LED */}
            <mesh position={[0.45, 0.02, 0.496]}>
              <boxGeometry args={[0.06, 0.03, 0.015]} />
              <meshBasicMaterial color={piOnline ? '#38BDF8' : '#64748B'} />
            </mesh>
          </group>
        ))}

        {/* Top 1U: Highlighted IoT-GSP VM / Docker Container Slice */}
        <group position={[0, 0.55, 0]}>
          <mesh position={[0, 0, 0.02]} castShadow>
            <boxGeometry args={[1.2, 0.17, 0.95]} />
            <meshStandardMaterial color="#0F172A" metalness={0.45} roughness={0.35} />
            <Edges color={piOnline ? '#10B981' : '#EF4444'} threshold={15} />
          </mesh>
          {/* Glowing VM Container Status Bar */}
          <mesh position={[-0.12, 0, 0.498]}>
            <boxGeometry args={[0.78, 0.055, 0.018]} />
            <meshBasicMaterial color={piOnline ? '#10B981' : '#EF4444'} />
          </mesh>
          {/* Container Power Indicator */}
          <mesh position={[0.45, 0, 0.498]}>
            <boxGeometry args={[0.08, 0.08, 0.018]} />
            <meshBasicMaterial color={piOnline ? '#34D399' : '#F87171'} />
          </mesh>
        </group>

        {/* Top Cooling Fan Unit */}
        <mesh position={[0, 0.69, 0]} castShadow>
          <boxGeometry args={[0.44, 0.04, 0.44]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.3} />
          <Edges color="#0F172A" threshold={15} />
        </mesh>
        <mesh ref={fanRef} position={[0, 0.72, 0]}>
          <boxGeometry args={[0.32, 0.02, 0.07]} />
          <meshStandardMaterial color="#0EA5E9" />
        </mesh>

        {/* Dual Gigabit RJ45 Uplink Port */}
        <mesh position={[0.58, 0.34, -0.24]} castShadow>
          <boxGeometry args={[0.18, 0.2, 0.24]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.7} roughness={0.25} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>
      </group>

      {/* Enterprise Core LAN Switch */}
      <group position={[0.68, 0.28, -0.24]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.38, 0.62]} />
          <meshStandardMaterial color="#334155" roughness={0.4} />
          <Edges color="#0F172A" threshold={15} />
        </mesh>
        <mesh position={[-0.2, 0.08, 0]}>
          <boxGeometry args={[0.02, 0.05, 0.36]} />
          <meshBasicMaterial color={piOnline ? '#38BDF8' : '#64748B'} />
        </mesh>
      </group>

      {/* Cat6 Ethernet Cable from Server Rack to Core LAN Switch */}
      <Line
        points={[
          [0.42, 0.49, -0.24],
          [0.56, 0.45, -0.24],
          [0.66, 0.36, -0.24],
        ]}
        color="#2563EB"
        lineWidth={3}
      />

      {/* Floating Pill Badge */}
      <Html position={[0, 1.15, 0]} center distanceFactor={9.5} zIndexRange={[10, 0]}>
        <div
          onClick={onTogglePi}
          title="Nhấn để bật/tắt Service trên Server Doanh Nghiệp"
          className="cursor-pointer select-none whitespace-nowrap rounded-xl border border-slate-300 bg-white/95 px-3 py-1.5 shadow-md hover:border-emerald-500"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                piOnline ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            <span>SERVER DOANH NGHIỆP (VM/DOCKER)</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-slate-600">
            <span>{piOnline ? 'LAN ONLINE' : 'OFFLINE'}</span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-emerald-700">DB: {dbCount} bản ghi</span>
          </div>
        </div>
      </Html>
    </group>
  );
};
