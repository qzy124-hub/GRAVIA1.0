import React, { useState, useEffect, useMemo, useRef } from 'react';
import Globe, { GlobeMethods } from 'react-globe.gl';
import * as THREE from 'three';
import { User, JournalEntry, MoodType } from '../types';
import { MOOD_COLORS } from '../constants';
import { X, Link2, ArrowLeft, Activity, Lock } from 'lucide-react';
import EmotionGallery, { createMoodTexture } from './EmotionGallery';
import EntryDetailModal from './EntryDetailModal';

interface NebulaSpaceProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  users: User[];
}

type ViewMode = 'list' | 'solo' | 'match' | 'gallery';

const NebulaSpace: React.FC<NebulaSpaceProps> = ({ isOpen, onClose, currentUser, users }) => {
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSelectedFriendId(null);
      setViewMode('list');
      setSelectedEntry(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const styleSheet = document.createElement("style");
    styleSheet.innerText = `
      @keyframes float {
        0% { transform: translateY(0px); }
        50% { transform: translateY(-15px); }
        100% { transform: translateY(0px); }
      }
      .animate-float {
        animation: float 8s ease-in-out infinite;
      }
      .animate-float-delayed {
        animation: float 9s ease-in-out infinite 2s;
      }
      @keyframes dash-flow {
        from { stroke-dashoffset: 50; }
        to { stroke-dashoffset: 0; }
      }
    `;
    document.head.appendChild(styleSheet);
    return () => {
        document.head.removeChild(styleSheet);
    }
  }, []);

  if (!isOpen || !currentUser) return null;

  const friends = users.filter(u => currentUser.friends.includes(u.id));
  const activeFriend = selectedFriendId ? users.find(u => u.id === selectedFriendId) : null;

  const handleViewMyNebula = () => {
    setSelectedFriendId(null);
    setViewMode('solo');
  };

  const handleSelectFriend = (id: string) => {
    setSelectedFriendId(id);
    setViewMode('match');
  };

  const handleBack = () => {
    setViewMode('list');
    setSelectedFriendId(null);
  };

  const handleGlobeClick = () => {
      if (viewMode === 'solo') {
          setViewMode('gallery');
      }
  };

  // --- COMPONENT: DOTTED CURVED RESONANCE LINE ---
  const ResonanceConnection = () => (
    <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full max-w-[800px] h-[300px] pointer-events-none z-0 flex items-center justify-center">
       <svg width="100%" height="100%" viewBox="0 0 800 300" overflow="visible">
          <defs>
             {/* Gradient for the line */}
            <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.0)" />
              <stop offset="20%" stopColor="rgba(147, 197, 253, 0.4)" />
              <stop offset="50%" stopColor="rgba(255, 255, 255, 1.0)" />
              <stop offset="80%" stopColor="rgba(147, 197, 253, 0.4)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.0)" />
            </linearGradient>
            
            {/* Glow Filter */}
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
            </filter>
          </defs>
          
          {/* Connecting Path */}
          <path 
            d="M 200,150 C 350,150 450,200 600,150" 
            fill="none" 
            stroke="url(#lineGradient)" 
            strokeWidth="1.5"
            strokeLinecap="round"
            filter="url(#glow)"
            style={{
                strokeDasharray: '6, 12', // Dotted line pattern
                animation: 'dash-flow 1s linear infinite' // Flowing animation
            }}
          />
          
          {/* Moving Particle on Line - Energy Transfer */}
          <circle r="3" fill="#ffffff" filter="url(#glow)">
             <animateMotion 
                dur="4s" 
                repeatCount="indefinite"
                path="M 200,150 C 350,150 450,200 600,150"
             />
          </circle>
          <circle r="3" fill="#ffffff" filter="url(#glow)" opacity="0.5">
             <animateMotion 
                dur="4s" 
                begin="2s"
                repeatCount="indefinite"
                path="M 600,150 C 450,200 350,150 200,150"
             />
          </circle>
       </svg>
    </div>
  );

  // --- COMPONENT: NEBULA SPHERE ---
  const NebulaSphere = ({ 
      user, 
      isMain, 
      delayAnimation, 
      align,
      isFriend 
  }: { 
      user: User, 
      isMain: boolean, 
      delayAnimation?: boolean, 
      align?: 'left' | 'right',
      isFriend?: boolean
  }) => {
    const globeRef = useRef<GlobeMethods | undefined>(undefined);
    const textureCache = useRef<Record<string, THREE.CanvasTexture>>({});

    useEffect(() => {
        if (globeRef.current) {
            // Enable full 360 interaction
            const controls = globeRef.current.controls();
            controls.enableZoom = false; 
            controls.autoRotate = true;
            controls.autoRotateSpeed = isFriend ? 0.3 : 0.5; // Friend moves slightly slower
            controls.enableDamping = true;
            controls.dampingFactor = 0.1;
            controls.enableRotate = true; // Interactive
            controls.minDistance = 200;
            controls.maxDistance = 600;
        }
    }, [isFriend]);

    // Cleanup textures
    useEffect(() => {
        return () => {
            Object.values(textureCache.current).forEach((t) => (t as THREE.CanvasTexture).dispose());
        };
    }, []);

    const visibleEntries = useMemo(() => {
        if (isFriend) {
            // RESONANCE FILTERING LOGIC
            // 1. Get current user moods to prioritize (simple heuristic)
            const myMoods = currentUser ? new Set(currentUser.currentMoods) : new Set();
            
            // 2. Score entries: 
            // +5 if matches current user mood (Resonance)
            // +1 if it is Public
            const scoredEntries = user.entries.map(e => {
                let score = 0;
                if (e.moods.some(m => myMoods.has(m))) score += 5;
                if (e.isPublic) score += 1;
                // Add some randomness so it's not always the exact same particles
                score += Math.random(); 
                return { entry: e, score };
            });

            // 3. Sort and take top 30
            const topEntries = scoredEntries
                .sort((a, b) => b.score - a.score)
                .slice(0, 30)
                .map(item => item.entry);

            return topEntries.map(e => ({
                ...e,
                lat: e.nebulaLocation.lat,
                lng: e.nebulaLocation.lng,
                alt: 0.15 // Float slightly higher
            }));
        } else {
            // MY NEBULA: Show 50 most recent
            return user.entries.slice(0, 50).map(e => ({
                ...e,
                lat: e.nebulaLocation.lat,
                lng: e.nebulaLocation.lng,
                alt: 0.1 
            }));
        }
    }, [user, isFriend, currentUser]);

    // Material
    const sphereMaterial = useMemo(() => new THREE.MeshPhongMaterial({
        color: user.color,
        transparent: true,
        opacity: 0.08, 
        side: THREE.DoubleSide,
        shininess: 30,
        specular: new THREE.Color(user.color).multiplyScalar(0.5),
        depthWrite: false
    }), [user.color]);

    const particleObject = (d: any) => {
        const entry = d as JournalEntry;
        const moodKey = entry.moods.sort().join('-') + entry.visuals.shape; 
        
        if (!textureCache.current[moodKey]) {
            textureCache.current[moodKey] = createMoodTexture(entry.moods, entry.visuals);
        }
        
        const material = new THREE.SpriteMaterial({
            map: textureCache.current[moodKey],
            transparent: true,
            opacity: 1.0, 
            depthWrite: false,
            blending: THREE.AdditiveBlending 
        });

        // PRIVATE ENTRY VISUALS
        if (isFriend && !entry.isPublic) {
            material.opacity = 0.4; // Dim private entries
            material.color = new THREE.Color(0x888888); // Desaturate/Grey out
            material.blending = THREE.NormalBlending; // Remove glow
        }

        const sprite = new THREE.Sprite(material);
        sprite.scale.set(10, 10, 1); 
        
        if (entry.visuals.shape !== 'smooth') {
             material.rotation = Math.random() * Math.PI * 2;
        }

        return sprite;
    };

    return (
        <div 
            className={`relative ${isMain ? 'w-[500px] h-[500px]' : 'w-[350px] h-[350px] md:w-[400px] md:h-[400px]'} 
                        transition-all duration-1000 
                        ${delayAnimation ? 'animate-float-delayed' : 'animate-float'}
                        group`}
        >
             {/* Connection Node Glow */}
             {align && (
                <div className={`absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-blue-200 rounded-full blur-sm z-0 opacity-80 shadow-[0_0_15px_rgba(255,255,255,0.8)] ${align === 'left' ? '-right-1' : '-left-1'}`}></div>
             )}

             {/* Outer Atmosphere Glow */}
            <div 
                className="absolute inset-0 rounded-full opacity-20 group-hover:opacity-40 transition-opacity duration-500 blur-2xl pointer-events-none"
                style={{ background: `radial-gradient(circle at 30% 30%, ${user.color}, transparent 70%)` }}
            ></div>

            {/* Title Label */}
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-10 text-center pointer-events-none transform group-hover:-translate-y-1 transition-transform w-full">
                <h3 className="text-xl md:text-2xl font-bold tracking-[0.15em] uppercase text-transparent bg-clip-text bg-gradient-to-b from-white to-white/60 drop-shadow-[0_2px_10px_rgba(255,255,255,0.3)]">
                   {user.id === 'current-user' ? 'Your Nebula' : user.name}
                </h3>
            </div>
            
            <Globe
                ref={globeRef}
                width={isMain ? 500 : 400}
                height={isMain ? 500 : 400}
                backgroundColor="rgba(0,0,0,0)"
                globeMaterial={sphereMaterial}
                globeImageUrl={null}
                
                customLayerData={visibleEntries}
                customThreeObject={particleObject}
                customThreeObjectUpdate={(obj: any, d: any) => {
                     const entry = d as JournalEntry;
                     const t = Date.now() * 0.001;
                     const { speed, shape } = entry.visuals;

                     // Freeze motion for private entries to make them look "locked"
                     if (isFriend && !entry.isPublic) {
                         return;
                     }

                     // Pulse
                     const pulseFreq = speed * 2;
                     const pulseAmt = shape === 'spiky' ? 0.3 : 0.1;
                     const scale = 10 + Math.sin(t * pulseFreq) * (10 * pulseAmt);
                     obj.scale.set(scale, scale, 1);

                     // Rotation
                     if (shape !== 'smooth') {
                         (obj.material as THREE.SpriteMaterial).rotation += 0.01 * speed;
                     }
                     
                     // Shimmer
                     (obj.material as THREE.SpriteMaterial).opacity = 0.9 + Math.sin(t * 3) * 0.1;
                }}
                
                onCustomLayerClick={(d: any) => {
                    const entry = d as JournalEntry;
                    
                    // HANDLE PRIVATE CLICK
                    if (isFriend && !entry.isPublic) {
                        return; 
                    }

                    setSelectedEntry(entry);
                    if (globeRef.current) {
                        globeRef.current.controls().autoRotate = false;
                    }
                }}
                onCustomLayerHover={(d: any) => {
                     const entry = d as JournalEntry;
                     const isClickable = !isFriend || (entry && entry.isPublic);
                     
                     document.body.style.cursor = entry ? (isClickable ? 'pointer' : 'not-allowed') : (isMain ? 'grab' : 'default');
                }}
                
                // Tooltip
                customLayerLabel={(d: any) => {
                    const entry = d as JournalEntry;
                    const moodStr = entry.moods[0] as MoodType;
                    
                    if (isFriend && !entry.isPublic) {
                        return `
                        <div style="background: rgba(20,20,20,0.9); color: #888; padding: 6px 12px; border-radius: 8px; font-size: 11px; font-family: 'Space Grotesk', sans-serif; border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
                           <div style="margin-right: 8px; display:flex; align-items:center;">
                             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                           </div>
                           <span style="letter-spacing: 1px; font-weight: 600;">PRIVATE MEMORY</span>
                        </div>`;
                    }

                    return `
                    <div style="background: rgba(0,0,0,0.7); color: white; padding: 6px 10px; border-radius: 6px; font-size: 10px; font-family: 'Space Grotesk', sans-serif; backdrop-filter: blur(8px); border: 1px solid rgba(255,255,255,0.2); box-shadow: 0 0 10px ${MOOD_COLORS[moodStr] || 'rgba(255,255,255,0.5)'};">
                        <span style="color:${MOOD_COLORS[moodStr] || 'white'}; font-weight:bold; margin-right:4px;">●</span> ${moodStr}
                    </div>
                `}}
            />
            
            {/* "Click to Enter" Hint for My Nebula */}
            {isMain && (
                <button 
                    onClick={handleGlobeClick}
                    className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[10px] text-blue-200 uppercase tracking-widest cursor-pointer hover:text-white transition-all bg-black/40 hover:bg-blue-900/30 px-6 py-2 rounded-full border border-blue-500/30 hover:border-blue-400"
                >
                    Expand Timeline
                </button>
            )}
        </div>
    );
  };

  // --- RENDER ---
  
  if (viewMode === 'gallery') {
      return <EmotionGallery user={currentUser} onClose={() => setViewMode('solo')} />
  }

  if (viewMode === 'list') {
    return (
      <div className="fixed bottom-24 right-10 w-80 bg-black/80 backdrop-blur-md border border-gray-800 rounded-2xl shadow-2xl z-50 animate-fade-in-up flex flex-col max-h-[50vh]">
        <div className="p-4 border-b border-gray-800 flex justify-between items-center">
          <div className="flex items-center space-x-2 text-purple-400">
            <Link2 size={16} />
            <h2 className="font-mono text-xs uppercase tracking-widest">Resonance Links</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={16} /></button>
        </div>

        <div className="p-2 space-y-2 overflow-y-auto custom-scrollbar flex-1">
           <button 
             onClick={handleViewMyNebula}
             className="w-full py-3 px-4 bg-blue-900/20 hover:bg-blue-900/40 border border-blue-500/20 rounded-lg text-blue-100 flex items-center justify-between group transition-all"
           >
             <span className="text-xs font-bold tracking-wider">PERSONAL NEBULA</span>
             <ArrowLeft size={14} className="opacity-0 group-hover:opacity-100 rotate-180 transition-all" />
           </button>

           <div className="h-px bg-gray-800 my-2"></div>

           {friends.length === 0 ? (
             <div className="text-center py-6 text-gray-600 text-[10px] uppercase tracking-wider">No active links</div>
           ) : (
             friends.map(friend => (
                <button 
                  key={friend.id} 
                  onClick={() => handleSelectFriend(friend.id)}
                  className="w-full flex items-center p-2 rounded-lg hover:bg-gray-800 transition-colors group"
                >
                   <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-black mr-3 shadow-lg group-hover:scale-110 transition-transform" style={{ backgroundColor: friend.color }}>
                      {friend.name.charAt(0)}
                   </div>
                   <div className="text-left">
                      <div className="text-sm text-gray-200">{friend.name}</div>
                      <div className="text-[10px] text-green-500 flex items-center"><Activity size={8} className="mr-1"/> Stable</div>
                   </div>
                </button>
             ))
           )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col animate-scale-in overflow-hidden">
      
      {/* Background */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-900 via-black to-black opacity-80 z-0"></div>
      <div className="absolute inset-0 pointer-events-none bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-30 z-0"></div>

      {/* Header */}
      <div className="relative z-10 px-10 py-8 flex justify-between items-center w-full">
        <button 
          onClick={handleBack} 
          className="flex items-center px-4 py-2 bg-transparent hover:bg-white/5 text-gray-400 hover:text-white border border-gray-800 rounded-full transition-all text-xs uppercase tracking-widest backdrop-blur-sm"
        >
          <ArrowLeft size={14} className="mr-2" /> Return
        </button>
        <div className="text-right">
             <h1 className="text-xl font-bold text-white tracking-[0.2em] uppercase">
                {viewMode === 'solo' ? 'My Nebula' : 'Resonance Path'}
             </h1>
             <p className="text-[10px] text-gray-500 uppercase tracking-[0.3em] mt-1">
                Visualizing Emotional Gravity
             </p>
        </div>
      </div>

      {/* 3D Scene Container */}
      <div className="flex-1 relative flex items-center justify-center perspective-[1000px]">
        
        {/* The Connection Line Layer */}
        {viewMode === 'match' && activeFriend && <ResonanceConnection />}

        {/* --- SPHERES --- */}
        {viewMode === 'solo' ? (
           <div className="relative z-10">
             <NebulaSphere user={currentUser} isMain={true} />
           </div>
        ) : (
           <div className="flex items-center justify-center gap-4 md:gap-32 px-4 md:px-10 relative z-10">
              {/* Left Sphere: Me */}
              <div className="relative scale-90 md:scale-100">
                  <NebulaSphere user={currentUser} isMain={false} align="right" />
              </div>
              
              {/* Right Sphere: Friend (with filtered resonance particles) */}
              {activeFriend && (
                  <div className="relative scale-90 md:scale-100">
                      <NebulaSphere 
                        user={activeFriend} 
                        isMain={false} 
                        delayAnimation={true} 
                        align="left" 
                        isFriend={true}
                      />
                  </div>
              )}
           </div>
        )}
      </div>

      {/* Footer / Legend */}
      <div className="absolute bottom-10 w-full text-center pointer-events-none z-10">
        <p className="text-[10px] tracking-[0.3em] text-gray-600 uppercase">
          {viewMode === 'match' ? 'White particles indicate resonance • Lock indicates private' : 'Click particles to explore memories • Drag to rotate'}
        </p>
      </div>

      {/* Detail Modal */}
      {selectedEntry && (
        <EntryDetailModal 
            entry={selectedEntry} 
            onClose={() => setSelectedEntry(null)} 
        />
      )}
    </div>
  );
};

export default NebulaSpace;