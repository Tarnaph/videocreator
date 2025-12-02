import React, { useState, useEffect, useRef } from 'react';
import { Pause, Play, Type, Settings, MoveVertical, Package, Loader2, Download, SkipBack, SkipForward } from 'lucide-react';
import { Scene, SubtitleStyle } from '../types';

interface PlayerProps {
    scenes: Scene[];
    backgroundMusicUrl: string | null;
    aspectRatio: '16:9' | '9:16';
    musicVolume: number;
    subtitleStyle: SubtitleStyle;
    showSubtitles: boolean;
    setShowSubtitles: (show: boolean) => void;
    setSubtitleStyle: (style: SubtitleStyle) => void;
    subtitlePosition: 'bottom' | 'middle' | 'top';
    setSubtitlePosition: (pos: 'bottom' | 'middle' | 'top') => void;
}

const Player: React.FC<PlayerProps> = ({ 
    scenes, 
    backgroundMusicUrl, 
    aspectRatio,
    musicVolume,
    subtitleStyle,
    showSubtitles,
    setShowSubtitles,
    setSubtitleStyle,
    subtitlePosition,
    setSubtitlePosition
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const currentScene = scenes[currentSceneIndex];

  const kenBurnsStyle = {
    animation: isPlaying ? 'kenBurns 10s ease-in-out infinite alternate' : 'none',
    transformOrigin: 'center center',
  };

  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      @keyframes kenBurns {
        0% { transform: scale(1.0); }
        100% { transform: scale(1.15); }
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    const music = musicRef.current;

    const handleEnded = () => {
        if (currentSceneIndex < scenes.length - 1) {
            setCurrentSceneIndex(prev => prev + 1);
        } else {
            setIsPlaying(false);
            setCurrentSceneIndex(0);
            if (music) music.pause();
        }
    };

    if (audio) {
        audio.addEventListener('ended', handleEnded);
    }

    return () => {
        if (audio) {
            audio.removeEventListener('ended', handleEnded);
        }
    };
  }, [scenes.length, currentSceneIndex]);

  useEffect(() => {
    if (isPlaying && audioRef.current) {
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.log("Playback prevented", error);
                setIsPlaying(false);
            });
        }
    }
    if (musicRef.current) {
        musicRef.current.volume = musicVolume;
    }
  }, [currentSceneIndex, isPlaying, musicVolume]);

  const togglePlay = () => {
    if (isPlaying) {
        setIsPlaying(false);
        audioRef.current?.pause();
        musicRef.current?.pause();
    } else {
        setIsPlaying(true);
        audioRef.current?.play();
        if (musicRef.current && backgroundMusicUrl) {
            if (musicRef.current.paused) {
                musicRef.current.currentTime = 0;
                musicRef.current.volume = musicVolume;
                musicRef.current.play().catch(console.error);
            }
        }
    }
  };

  const handleExportVideo = async () => {
    if (scenes.length === 0) return;
    setIsExporting(true);
    setIsPlaying(false); 
    const originalTitle = document.title;
    document.title = "Renderizando...";

    try {
        const canvas = canvasRef.current;
        if(!canvas) throw new Error("No canvas");
        const ctx = canvas.getContext('2d', { alpha: false });
        if(!ctx) throw new Error("No context");

        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const actx = new AudioContextClass();
        const dest = actx.createMediaStreamDestination();
        const musicGain = actx.createGain();
        musicGain.gain.value = musicVolume;
        musicGain.connect(dest);

        let musicBuffer: AudioBuffer | null = null;
        if (backgroundMusicUrl) {
            try {
                const resp = await fetch(backgroundMusicUrl);
                const ab = await resp.arrayBuffer();
                musicBuffer = await actx.decodeAudioData(ab);
            } catch (e) {
                console.warn("Failed to load background music for export", e);
            }
        }

        let musicSource: AudioBufferSourceNode | null = null;
        if (musicBuffer) {
            musicSource = actx.createBufferSource();
            musicSource.buffer = musicBuffer;
            musicSource.loop = true;
            musicSource.connect(musicGain);
            musicSource.start(0);
        }

        const canvasStream = canvas.captureStream(30); 
        const combinedTracks = [...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()];
        const combinedStream = new MediaStream(combinedTracks);
        
        const recorder = new MediaRecorder(combinedStream, { 
            mimeType: 'video/webm;codecs=vp9,opus',
            videoBitsPerSecond: 8000000
        });
        
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (e) => { if(e.data.size > 0) chunks.push(e.data); };
        
        const recordingPromise = new Promise<void>((resolve) => {
            recorder.onstop = () => resolve();
        });

        recorder.start();

        for (const scene of scenes) {
            let img: HTMLImageElement | null = null;
            if (scene.imageUrl) {
                img = new Image();
                img.crossOrigin = "anonymous";
                await new Promise((resolve) => {
                    img!.onload = resolve;
                    img!.onerror = resolve;
                    img!.src = scene.imageUrl!;
                });
            }

            let audioDurationMs = 3000;
            if (scene.audioUrl) {
                try {
                    const resp = await fetch(scene.audioUrl);
                    const ab = await resp.arrayBuffer();
                    const audioBuffer = await actx.decodeAudioData(ab);
                    audioDurationMs = audioBuffer.duration * 1000;
                    
                    const source = actx.createBufferSource();
                    source.buffer = audioBuffer;
                    source.connect(dest);
                    source.start(actx.currentTime);
                } catch(e) {
                    console.warn("Failed to load scene audio", e);
                }
            }

            let finalDurationMs = audioDurationMs + 500;
            if (scene.manualDuration) {
                finalDurationMs = scene.manualDuration * 1000;
            }
            
            const startTime = Date.now();
            const fps = 30;
            const frameInterval = 1000 / fps;
            
            let loopTime = 0;
            while (loopTime < finalDurationMs) {
                const loopStart = Date.now();
                const progress = loopTime / finalDurationMs;
                const scale = 1.0 + (0.15 * progress);
                
                ctx.fillStyle = '#000';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                if (img) {
                    const w = canvas.width;
                    const h = canvas.height;
                    const imgRatio = img.width / img.height;
                    const canvasRatio = w / h;
                    
                    let drawW, drawH;
                    if (imgRatio > canvasRatio) {
                        drawH = h;
                        drawW = h * imgRatio;
                    } else {
                        drawW = w;
                        drawH = w / imgRatio;
                    }
                    
                    const offsetX = (w - drawW) / 2;
                    const offsetY = (h - drawH) / 2;

                    ctx.save();
                    ctx.translate(w/2, h/2);
                    ctx.scale(scale, scale);
                    ctx.translate(-w/2, -h/2);
                    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
                    ctx.restore();
                }

                if (showSubtitles && scene.narration) {
                    ctx.font = "bold 48px sans-serif";
                    ctx.textAlign = "center";
                    ctx.textBaseline = "bottom";
                    ctx.shadowColor = "rgba(0,0,0,0.8)";
                    ctx.shadowBlur = 4;
                    ctx.shadowOffsetX = 2;
                    ctx.shadowOffsetY = 2;

                    const text = scene.narration;
                    const maxWidth = canvas.width * 0.8;
                    const x = canvas.width / 2;
                    
                    let y = canvas.height - 100;
                    if (subtitlePosition === 'middle') y = canvas.height / 2;
                    if (subtitlePosition === 'top') y = 150;
                    
                    const words = text.split(' ');
                    let line = '';
                    const lines = [];
                    
                    for(let n = 0; n < words.length; n++) {
                        const testLine = line + words[n] + ' ';
                        const metrics = ctx.measureText(testLine);
                        if (metrics.width > maxWidth && n > 0) {
                            lines.push(line);
                            line = words[n] + ' ';
                        } else {
                            line = testLine;
                        }
                    }
                    lines.push(line);

                    lines.forEach((line, i) => {
                        const lineY = y - ((lines.length - 1 - i) * 60);
                        if (subtitleStyle === SubtitleStyle.MODERN) {
                             const textWidth = ctx.measureText(line).width;
                             ctx.fillStyle = "rgba(0,0,0,0.6)";
                             ctx.fillRect(x - textWidth/2 - 10, lineY - 48, textWidth + 20, 60);
                        }
                        ctx.fillStyle = subtitleStyle === SubtitleStyle.CLASSIC ? '#FFD700' : '#ffffff';
                        ctx.fillText(line, x, lineY);
                    });
                    ctx.shadowColor = "transparent";
                }

                const elapsed = Date.now() - loopStart;
                const delay = Math.max(0, frameInterval - elapsed);
                await new Promise(r => setTimeout(r, delay));
                loopTime = Date.now() - startTime;
            }
        }

        musicSource?.stop();
        recorder.stop();
        await recordingPromise;
        actx.close();

        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `video_${Date.now()}.webm`;
        a.click();
        
    } catch (e) {
        console.error("Export failed", e);
        alert("Erro ao exportar vídeo. Tente a opção 'Baixar Assets' se o problema persistir.");
    } finally {
        setIsExporting(false);
        document.title = originalTitle;
    }
  };

  const handleDownloadZip = async () => {
    if (scenes.length === 0) return;
    
    // @ts-ignore
    if (!window.JSZip) {
        alert("A funcionalidade ZIP ainda está carregando. Tente novamente em alguns segundos.");
        return;
    }

    setIsZipping(true);

    try {
        // @ts-ignore
        const zip = new window.JSZip();
        const mediaFolder = zip.folder("media");
        const scriptFolder = zip.folder("script");

        const scriptContent = scenes.map((s, i) => 
            `Scene ${i+1}:\nNarration: ${s.narration}\nVisual Prompt: ${s.visualPrompt}\nDuration: ${s.manualDuration || 'Auto'}s\n`
        ).join('\n---\n');
        scriptFolder?.file("script.txt", scriptContent);

        await Promise.all(scenes.map(async (scene, i) => {
            const index = (i + 1).toString().padStart(2, '0');
            if (scene.imageUrl) {
                const base64Data = scene.imageUrl.split(',')[1];
                if (base64Data) {
                    mediaFolder?.file(`scene_${index}.jpg`, base64Data, {base64: true});
                }
            }
            if (scene.audioUrl) {
                try {
                    const response = await fetch(scene.audioUrl);
                    const blob = await response.blob();
                    mediaFolder?.file(`scene_${index}.wav`, blob);
                } catch (e) {
                    console.error("Failed to add audio to zip", e);
                }
            }
        }));

        const content = await zip.generateAsync({type: "blob"});
        const url = URL.createObjectURL(content);
        const a = document.createElement('a');
        a.href = url;
        a.download = "projeto_video_ia_assets.zip";
        a.click();

    } catch (e) {
        console.error("Zip failed", e);
        alert("Erro ao criar arquivo ZIP.");
    } finally {
        setIsZipping(false);
    }
  };

  const aspectRatioClass = aspectRatio === '16:9' ? 'aspect-video' : 'aspect-[9/16] h-[600px]';

  const getSubtitleClasses = (style: SubtitleStyle) => {
      switch(style) {
          case SubtitleStyle.MODERN: return "bg-black/70 text-white px-6 py-3 rounded-xl font-sans font-medium backdrop-blur-sm shadow-xl";
          case SubtitleStyle.CLASSIC: return "text-yellow-400 font-bold font-serif text-shadow-outline px-4 py-2 drop-shadow-md tracking-wide"; 
          case SubtitleStyle.MINIMAL: return "text-white/90 font-light tracking-wider bg-black/20 px-4 py-2 rounded";
          case SubtitleStyle.KARAOKE: return "bg-white text-purple-600 px-6 py-3 font-bold rounded-full shadow-lg border-2 border-purple-600";
          default: return "bg-black/60 text-white px-4 py-2 rounded-lg";
      }
  };

  let subtitlePosClass = "bottom-12";
  if (subtitlePosition === 'middle') subtitlePosClass = "top-1/2 -translate-y-1/2";
  if (subtitlePosition === 'top') subtitlePosClass = "top-12";

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto sticky top-6">
      <div className={`relative bg-black rounded-lg overflow-hidden shadow-2xl ${aspectRatioClass} flex items-center justify-center group ring-1 ring-white/10`}>
        
        {currentScene?.imageUrl ? (
            <div className="w-full h-full overflow-hidden">
                <img 
                    key={currentScene.imageUrl} 
                    src={currentScene.imageUrl} 
                    alt="Scene visual" 
                    style={kenBurnsStyle}
                    className={`w-full h-full object-cover animate-fade-in origin-center`}
                />
            </div>
        ) : (
          <div className="text-gray-500 flex flex-col items-center animate-pulse">
            <div className="w-16 h-16 border-2 border-gray-700 border-dashed rounded mb-2" />
            <span>Gerando Visual...</span>
          </div>
        )}

        <canvas ref={canvasRef} className="hidden" width={aspectRatio === '16:9' ? 1920 : 1080} height={aspectRatio === '16:9' ? 1080 : 1920} />

        {showSubtitles && currentScene?.narration && (
            <div className={`absolute left-8 right-8 text-center animate-fade-in z-10 ${subtitlePosClass}`}>
                <p className={`inline-block text-xl md:text-2xl max-w-full leading-relaxed ${getSubtitleClasses(subtitleStyle)}`}>
                    {currentScene.narration}
                </p>
            </div>
        )}

        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-20 pointer-events-none">
           <button 
             onClick={togglePlay}
             className="bg-white/20 backdrop-blur-md hover:bg-white/40 p-6 rounded-full text-white transition-all transform hover:scale-110 pointer-events-auto"
           >
             {isPlaying ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" className="ml-2"/>}
           </button>
        </div>
      </div>

      <audio ref={audioRef} src={currentScene?.audioUrl} className="hidden"/>
      <audio ref={musicRef} src={backgroundMusicUrl || undefined} loop className="hidden"/>

      <div className="mt-4 bg-white p-4 rounded-xl shadow-sm border border-gray-200">
        
        <div className="flex gap-1 h-1.5 w-full mb-4">
            {scenes.map((_, idx) => (
                <div 
                    key={idx} 
                    className={`flex-1 rounded-full transition-colors duration-300 ${idx <= currentSceneIndex ? 'bg-purple-600' : 'bg-gray-200'}`} 
                />
            ))}
        </div>

        <div className="flex items-center justify-between">
            
            <div className="flex items-center gap-2">
                <button 
                    onClick={() => setShowSubtitles(!showSubtitles)}
                    className={`p-2 rounded-lg transition-colors ${showSubtitles ? 'text-purple-600 bg-purple-50' : 'text-gray-400 hover:bg-gray-100'}`}
                    title="Ligar/Desligar Legendas"
                >
                    <Type size={20} />
                </button>
                
                <div className="relative group/subs">
                    <button className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-purple-600 transition-colors">
                         <Settings size={20} />
                    </button>
                    
                    <div className="absolute bottom-full left-0 mb-2 hidden group-hover/subs:block bg-white border border-gray-200 shadow-lg rounded-lg p-3 w-48 z-30">
                        <p className="text-xs font-semibold text-gray-400 mb-2 px-1 uppercase">Estilo</p>
                        <div className="mb-3 space-y-1">
                            {Object.values(SubtitleStyle).map(style => (
                                <button
                                    key={style}
                                    onClick={() => setSubtitleStyle(style)}
                                    className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-gray-50 ${subtitleStyle === style ? 'text-purple-600 font-bold bg-purple-50' : 'text-gray-600'}`}
                                >
                                    {style}
                                </button>
                            ))}
                        </div>
                        
                        <div className="border-t border-gray-100 my-2"></div>

                        <p className="text-xs font-semibold text-gray-400 mb-2 px-1 uppercase">Posição Vertical</p>
                        <div className="flex bg-gray-100 rounded p-1">
                            <button onClick={() => setSubtitlePosition('top')} className={`flex-1 py-1 rounded text-xs ${subtitlePosition === 'top' ? 'bg-white shadow text-purple-600' : 'text-gray-500'}`} title="Topo"><MoveVertical size={12} className="mx-auto rotate-180" /></button>
                            <button onClick={() => setSubtitlePosition('middle')} className={`flex-1 py-1 rounded text-xs ${subtitlePosition === 'middle' ? 'bg-white shadow text-purple-600' : 'text-gray-500'}`} title="Meio"><MoveVertical size={12} className="mx-auto" /></button>
                            <button onClick={() => setSubtitlePosition('bottom')} className={`flex-1 py-1 rounded text-xs ${subtitlePosition === 'bottom' ? 'bg-white shadow text-purple-600' : 'text-gray-500'}`} title="Base"><MoveVertical size={12} className="mx-auto" /></button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-6">
                <button className="text-gray-400 hover:text-gray-800 disabled:opacity-30" onClick={() => setCurrentSceneIndex(Math.max(0, currentSceneIndex - 1))} disabled={currentSceneIndex === 0}>
                    <SkipBack size={24} />
                </button>
                <button 
                    onClick={togglePlay}
                    className="w-12 h-12 bg-black text-white rounded-full flex items-center justify-center hover:bg-gray-800 shadow-lg active:scale-95 transition-transform"
                >
                    {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-1"/>}
                </button>
                <button className="text-gray-400 hover:text-gray-800 disabled:opacity-30" onClick={() => setCurrentSceneIndex(Math.min(scenes.length - 1, currentSceneIndex + 1))} disabled={currentSceneIndex === scenes.length - 1}>
                    <SkipForward size={24} />
                </button>
            </div>

            <div className="flex items-center gap-2">
                <button 
                    onClick={handleDownloadZip}
                    disabled={isZipping || scenes.length === 0}
                    className={`
                        flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors border border-gray-200
                        ${isZipping ? 'bg-gray-50 text-gray-400' : 'bg-white text-gray-700 hover:bg-gray-50'}
                    `}
                    title="Baixar imagens e áudios para edição externa"
                >
                    {isZipping ? <Loader2 size={16} className="animate-spin" /> : <Package size={16} />}
                    <span className="hidden sm:inline">Baixar Assets</span>
                </button>

                <button 
                    onClick={handleExportVideo}
                    disabled={isExporting || scenes.length === 0}
                    className={`
                        flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors
                        ${isExporting ? 'bg-gray-100 text-gray-400' : 'bg-black text-white hover:bg-gray-800'}
                    `}
                >
                    {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    <span>Baixar Vídeo</span>
                </button>
            </div>
        </div>
      </div>
    </div>
  );
};

export default Player;