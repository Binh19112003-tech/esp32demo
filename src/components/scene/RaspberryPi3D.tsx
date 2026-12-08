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

      {/* Base tray */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 0.14, 1.45]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
        <Edges color="#1E293B" threshold={15} />
      </mesh>

      {/* Raspberry Pi 4/5 Green PCB */}
      <group position={[-0.2, 0.21, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.06, 0.88]} />
          <meshStandardMaterial color="#15803D" roughness={0.45} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* Ethernet RJ45 Port */}
        <mesh position={[0.48, 0.11, -0.24]} castShadow>
          <boxGeometry args={[0.3, 0.22, 0.24]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.7} roughness={0.25} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* 2x Dual USB-A Ports */}
        <mesh position={[0.48, 0.11, 0.04]} castShadow>
          <boxGeometry args={[0.28, 0.22, 0.2]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.25} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>
        <mesh position={[0.48, 0.11, 0.28]} castShadow>
          <boxGeometry args={[0.28, 0.22, 0.2]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.25} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* Aluminum Heatsink + Fan */}
        <mesh position={[-0.1, 0.09, 0.02]} castShadow>
          <boxGeometry args={[0.36, 0.12, 0.36]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.3} />
          <Edges color="#0F172A" threshold={15} />
        </mesh>
        <mesh ref={fanRef} position={[-0.1, 0.16, 0.02]}>
          <boxGeometry args={[0.26, 0.02, 0.06]} />
          <meshStandardMaterial color="#F97316" />
        </mesh>

        {/* 40-Pin GPIO Header */}
        <mesh position={[-0.1, 0.06, -0.34]} castShadow>
          <boxGeometry args={[0.72, 0.08, 0.1]} />
          <meshStandardMaterial color="#1E293B" />
          <Edges color="#EAB308" threshold={15} />
        </mesh>

        {/* Power LED */}
        <mesh position={[-0.52, 0.05, 0.32]}>
          <boxGeometry args={[0.07, 0.04, 0.07]} />
          <meshBasicMaterial color={piOnline ? '#10B981' : '#EF4444'} />
        </mesh>
      </group>

      {/* Mini Hospital LAN Switch / DB Server Block */}
      <group position={[0.66, 0.28, -0.24]}>
        <mesh castShadow>
          <boxGeometry args={[0.36, 0.38, 0.6]} />
          <meshStandardMaterial color="#334155" roughness={0.4} />
          <Edges color="#0F172A" threshold={15} />
        </mesh>
        <mesh position={[-0.19, 0.08, 0]}>
          <boxGeometry args={[0.02, 0.05, 0.35]} />
          <meshBasicMaterial color={piOnline ? '#38BDF8' : '#64748B'} />
        </mesh>
      </group>

      {/* Cat6 Ethernet Cable from Pi to LAN Switch */}
      <Line
        points={[
          [0.42, 0.32, -0.24],
          [0.54, 0.42, -0.24],
          [0.64, 0.36, -0.24],
        ]}
        color="#2563EB"
        lineWidth={3}
      />

      {/* Floating Pill Badge */}
      <Html position={[0, 0.95, 0]} center distanceFactor={9.5} zIndexRange={[10, 0]}>
        <div
          onClick={onTogglePi}
          title="Nhấn để bật/tắt Raspberry Pi Gateway"
          className="cursor-pointer select-none whitespace-nowrap rounded-xl border border-slate-300 bg-white/95 px-3 py-1.5 shadow-md hover:border-emerald-500"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                piOnline ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            <span>RASPBERRY PI GATEWAY</span>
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
