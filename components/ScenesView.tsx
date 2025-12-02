import React, { useState, useRef } from 'react';
import { Loader2, Edit3, RefreshCw, Sparkles, Play, Mic, Clock, AlertCircle, Image as ImageIcon, Crown, User, X, Copy, Check } from 'lucide-react';
import { Scene, ImageStyle, NarrativeTone, ImageModelType } from '../types';
import { generateImage, generateSpeech, rewriteNarrations } from '../services/geminiService';

interface ScenesViewProps {
    scenes: Scene[];
    setScenes: React.Dispatch<React.SetStateAction<Scene[]>>;
    selectedVoice: string;
    aspectRatio: '16:9' | '9:16';
    imageStyle: ImageStyle;
    setImageStyle: (style: ImageStyle) => void;
    imageModel: ImageModelType;
    setImageModel: (model: ImageModelType) => void;
}

const VisualPromptControl: React.FC<{ value: string; onChange: (val: string) => void }> = ({ value, onChange }) => {
    const [copied, setCopied] = useState(false);
    
    const handleCopy = () => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="group/prompt">
            <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-gray-400 uppercase">Prompt Visual</label>
                <button
                    onClick={handleCopy}
                    className={`p-1 rounded transition-colors flex items-center gap-1 text-[10px] uppercase font-medium ${copied ? 'text-green-600 bg-green-50' : 'text-gray-400 hover:text-purple-600 hover:bg-purple-50'}`}
                    title="Copiar Prompt"
                >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied && <span>Copiado</span>}
                </button>
            </div>
            <textarea
                className="w-full text-xs text-gray-600 italic border border-transparent hover:border-gray-200 focus:border-purple-300 focus:bg-white focus:ring-2 focus:ring-purple-100 rounded-lg p-2 resize-y bg-gray-50/50 transition-all min-h-[60px]"
                rows={3}
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    );
};

const ScenesView: React.FC<ScenesViewProps> = ({ scenes, setScenes, selectedVoice, aspectRatio, imageStyle, setImageStyle, imageModel, setImageModel }) => {
    const [isBulkGenerating, setIsBulkGenerating] = useState(false);
    const [isRewriting, setIsRewriting] = useState(false);
    const [narrativeTone, setNarrativeTone] = useState<NarrativeTone>(NarrativeTone.NEUTRAL);
    const [referenceImage, setReferenceImage] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const checkApiKey = async () => {
        // @ts-ignore
        if (window.aistudio && window.aistudio.hasSelectedApiKey && window.aistudio.openSelectKey) {
            // @ts-ignore
            const hasKey = await window.aistudio.hasSelectedApiKey();
            if (!hasKey) {
                // @ts-ignore
                await window.aistudio.openSelectKey();
                // Return status of key presence after dialog interaction (assuming success for smoother flow or checking again)
                // @ts-ignore
                return await window.aistudio.hasSelectedApiKey();
            }
            return true;
        }
        return true; // Fallback for environments without aistudio wrapper
    };

    const handleModelChange = async (newModel: ImageModelType) => {
        if (newModel === 'pro') {
            const confirmed = await checkApiKey();
            if (confirmed) {
                setImageModel('pro');
            }
        } else {
            setImageModel('standard');
        }
    };
  
    const updateScene = (id: string, updates: Partial<Scene>) => {
      setScenes(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
    };

    const handleReferenceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setReferenceImage(event.target?.result as string);
            };
            reader.readAsDataURL(file);
        }
    };
  
    const handleGenerateImage = async (scene: Scene) => {
      if (scene.isGeneratingImage) return;

      if (imageModel === 'pro') {
          await checkApiKey();
      }
      
      updateScene(scene.id, { isGeneratingImage: true, error: undefined });
      try {
          const imageUrl = await generateImage(scene.visualPrompt, aspectRatio, imageStyle, imageModel, referenceImage);
          updateScene(scene.id, { imageUrl, isGeneratingImage: false });
      } catch (e: any) {
          updateScene(scene.id, { 
              isGeneratingImage: false, 
              error: e?.message || "Erro ao gerar imagem" 
          });
      }
    };
  
    const handleGenerateAudio = async (scene: Scene) => {
      if (scene.isGeneratingAudio) return;
  
      updateScene(scene.id, { isGeneratingAudio: true, error: undefined });
      try {
          const audioUrl = await generateSpeech(scene.narration, selectedVoice);
          updateScene(scene.id, { audioUrl, isGeneratingAudio: false });
      } catch (e: any) {
          updateScene(scene.id, { 
              isGeneratingAudio: false,
              error: e?.message || "Erro ao gerar áudio"
          });
      }
    };

    const handleRewriteScript = async () => {
        if (scenes.length === 0) return;
        setIsRewriting(true);
        try {
            const updates = await rewriteNarrations(scenes, narrativeTone);
            
            setScenes(prev => prev.map(scene => {
                const update = updates.find((u: any) => u.id === scene.id);
                if (update) {
                    return { 
                        ...scene, 
                        narration: update.newText,
                        audioUrl: undefined // Invalidate audio
                    };
                }
                return scene;
            }));
        } catch (e) {
            console.error(e);
            alert("Falha ao reescrever roteiro.");
        } finally {
            setIsRewriting(false);
        }
    };
  
    const processQueue = async (tasks: (() => Promise<void>)[], concurrency: number) => {
      let index = 0;
      const activePromises: Promise<void>[] = [];
  
      const runNext = async (): Promise<void> => {
        if (index >= tasks.length) return;
        const currentIndex = index++;
        const task = tasks[currentIndex];
        try { await task(); } catch (e) { console.error("Queue task failed", e); }
        return runNext();
      };
  
      const limit = Math.min(concurrency, tasks.length);
      for (let i = 0; i < limit; i++) {
        activePromises.push(runNext());
      }
      await Promise.all(activePromises);
    };
  
    const handleMagicGenerate = async () => {
        setIsBulkGenerating(true);
        
        if (imageModel === 'pro') {
            await checkApiKey();
        }

        const audioTasks: (() => Promise<void>)[] = [];
        const imageTasks: (() => Promise<void>)[] = [];

        scenes.forEach(scene => {
            const needsAudio = (!scene.audioUrl && !scene.isGeneratingAudio) || (scene.error && !scene.audioUrl);
            if (needsAudio) audioTasks.push(() => handleGenerateAudio(scene));
        });
        
        scenes.forEach(scene => {
            const needsImage = (!scene.imageUrl && !scene.isGeneratingImage) || (scene.error && !scene.imageUrl);
            if (needsImage) imageTasks.push(() => handleGenerateImage(scene));
        });

        // High concurrency for speed
        await Promise.all([
            processQueue(audioTasks, 10), 
            processQueue(imageTasks, 3) // Lower concurrency for image gen if Pro model to avoid rate limits
        ]);
        
        setIsBulkGenerating(false);
    };
  
    const hasErrors = scenes.some(s => s.error);
  
    return (
      <div className="h-full flex flex-col">
          <div className="px-8 py-4 border-b border-gray-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10 space-y-4">
              <div className="flex justify-between items-center">
                  <div>
                      <h2 className="text-xl font-bold text-gray-800">Editor de Cenas</h2>
                  </div>
                  
                  <div className="flex gap-2">
                      <button 
                        onClick={handleRewriteScript}
                        disabled={isRewriting || isBulkGenerating}
                        className="flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 text-purple-600 font-medium text-sm hover:bg-purple-50 transition-all disabled:opacity-50"
                        title="Reescrever narrações com IA"
                      >
                        {isRewriting ? <Loader2 size={16} className="animate-spin"/> : <Edit3 size={16}/>}
                        <span className="hidden sm:inline">Reescrever Texto</span>
                      </button>

                      <button 
                          onClick={handleMagicGenerate}
                          disabled={isBulkGenerating}
                          className={`
                              flex items-center gap-2 px-5 py-2.5 rounded-full text-white font-medium shadow-lg transition-all
                              ${isBulkGenerating 
                                  ? 'bg-gray-400 cursor-not-allowed' 
                                  : hasErrors 
                                      ? 'bg-red-500 hover:bg-red-600 hover:scale-105' 
                                      : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:scale-105'
                              }
                          `}
                      >
                          {isBulkGenerating ? (
                              <>
                                  <Loader2 size={18} className="animate-spin"/>
                                  <span>Processando...</span>
                              </>
                          ) : hasErrors ? (
                              <>
                                  <RefreshCw size={18} />
                                  <span>Corrigir Falhas</span>
                              </>
                          ) : (
                              <>
                                  <Sparkles size={18} />
                                  <span>Gerar Tudo (Magic)</span>
                              </>
                          )}
                      </button>
                  </div>
              </div>
  
              <div className="flex flex-wrap items-center gap-4 text-sm">
                  <div className="flex items-center gap-2">
                      <span className="text-gray-500 font-medium">Estilo Visual:</span>
                      <select 
                          value={imageStyle}
                          onChange={(e) => setImageStyle(e.target.value as ImageStyle)}
                          className="bg-gray-100 border-transparent rounded-lg py-1.5 px-3 text-gray-700 focus:ring-2 focus:ring-purple-500 outline-none cursor-pointer hover:bg-gray-200 transition-colors"
                      >
                          {Object.values(ImageStyle).map(style => (
                              <option key={style} value={style}>{style}</option>
                          ))}
                      </select>
                  </div>

                  <div className="flex items-center gap-2">
                      <span className="text-gray-500 font-medium">Modelo de Imagem:</span>
                      <div className="bg-gray-100 rounded-lg p-1 flex">
                        <button
                            onClick={() => handleModelChange('standard')}
                            className={`px-3 py-1 text-xs rounded-md font-medium transition-all ${imageModel === 'standard' ? 'bg-white shadow text-gray-800' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            Flash (Rápido)
                        </button>
                        <button
                            onClick={() => handleModelChange('pro')}
                            className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1 ${imageModel === 'pro' ? 'bg-gradient-to-r from-amber-200 to-yellow-400 shadow text-amber-900' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <Crown size={10} />
                            Pro (Alta Qualidade)
                        </button>
                      </div>
                  </div>

                  <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
                      <span className="text-gray-500 font-medium">Personagem:</span>
                      <input 
                          type="file" 
                          ref={fileInputRef} 
                          className="hidden" 
                          accept="image/*" 
                          onChange={handleReferenceUpload} 
                      />
                      
                      {referenceImage ? (
                          <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 pl-1 pr-2 py-0.5 rounded-full">
                              <img src={referenceImage} alt="Ref" className="w-6 h-6 rounded-full object-cover border border-purple-300" />
                              <span className="text-xs text-purple-700 font-medium truncate max-w-[80px]">Ref. Ativa</span>
                              <button 
                                  onClick={() => { setReferenceImage(null); if(fileInputRef.current) fileInputRef.current.value = ''; }}
                                  className="text-purple-400 hover:text-purple-700"
                              >
                                  <X size={14} />
                              </button>
                          </div>
                      ) : (
                          <button 
                              onClick={() => fileInputRef.current?.click()}
                              className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-medium transition-colors"
                              title="Enviar foto para consistência de personagem"
                          >
                              <User size={14} />
                              <span>Enviar Foto</span>
                          </button>
                      )}
                  </div>

                  <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
                      <span className="text-gray-500 font-medium">Tom Narrativo:</span>
                      <select 
                          value={narrativeTone}
                          onChange={(e) => setNarrativeTone(e.target.value as NarrativeTone)}
                          className="bg-gray-100 border-transparent rounded-lg py-1.5 px-3 text-gray-700 focus:ring-2 focus:ring-purple-500 outline-none cursor-pointer hover:bg-gray-200 transition-colors"
                      >
                          {Object.values(NarrativeTone).map(tone => (
                              <option key={tone} value={tone}>{tone}</option>
                          ))}
                      </select>
                  </div>
              </div>
          </div>
  
          <div className="flex-1 overflow-y-auto p-8 space-y-6">
              {scenes.map((scene, index) => (
                  <div key={scene.id} className={`bg-white rounded-xl shadow-sm border p-4 flex gap-6 group hover:shadow-md transition-shadow ${scene.error ? 'border-red-300 ring-1 ring-red-100' : 'border-gray-200'}`}>
                      <div className="text-xs font-bold text-gray-300 pt-1 w-6 flex flex-col items-center gap-2">
                          {(index + 1).toString().padStart(2, '0')}
                      </div>
  
                      <div className="flex-1 space-y-4">
                          <div>
                              <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Locução</label>
                              <textarea
                                  className="w-full text-sm text-gray-700 border-none focus:ring-0 p-0 resize-none bg-transparent"
                                  rows={2}
                                  value={scene.narration}
                                  onChange={(e) => updateScene(scene.id, { narration: e.target.value })}
                              />
                              <div className="mt-2 flex items-center gap-3">
                                  {scene.audioUrl ? (
                                      <button 
                                          onClick={() => new Audio(scene.audioUrl).play()}
                                          className="flex items-center gap-2 text-xs font-medium text-purple-600 bg-purple-50 px-3 py-1.5 rounded-md hover:bg-purple-100"
                                      >
                                          <Play size={12} fill="currentColor" /> Ouvir
                                      </button>
                                  ) : (
                                      <button 
                                          onClick={() => handleGenerateAudio(scene)}
                                          disabled={scene.isGeneratingAudio}
                                          className={`flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-md transition-colors
                                              ${scene.error && !scene.isGeneratingAudio ? 'text-red-600 bg-red-50 hover:bg-red-100' : 'text-gray-500 bg-gray-100 hover:bg-gray-200'}
                                          `}
                                      >
                                          {scene.isGeneratingAudio ? <Loader2 size={12} className="animate-spin"/> : <Mic size={12} />}
                                          {scene.error && !scene.isGeneratingAudio ? 'Tentar Novamente' : 'Gerar Voz'}
                                      </button>
                                  )}
                                  
                                  <div className="flex items-center gap-2 border-l border-gray-200 pl-3">
                                      <Clock size={12} className="text-gray-400" />
                                      <input 
                                        type="number" 
                                        min="1" 
                                        max="120"
                                        className="w-12 bg-gray-50 border border-gray-200 rounded px-1 py-0.5 text-xs text-center focus:ring-1 focus:ring-purple-500 outline-none"
                                        placeholder="Auto"
                                        value={scene.manualDuration || ''}
                                        onChange={(e) => updateScene(scene.id, { manualDuration: e.target.value ? parseFloat(e.target.value) : undefined })}
                                        title="Duração manual em segundos (deixe vazio para auto)"
                                      />
                                      <span className="text-[10px] text-gray-400">seg</span>
                                  </div>
                              </div>
                          </div>
  
                           <VisualPromptControl 
                                value={scene.visualPrompt} 
                                onChange={(val) => updateScene(scene.id, { visualPrompt: val })} 
                           />
                           
                           {scene.error && (
                              <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 p-2 rounded mt-2 border border-red-100">
                                  <AlertCircle size={14} className="flex-shrink-0" />
                                  <span>{scene.error}</span>
                              </div>
                           )}
                      </div>
  
                      <div className="w-48 flex-shrink-0 flex flex-col gap-2">
                          <div className={`relative aspect-video bg-gray-100 rounded-lg overflow-hidden border group/image ${scene.error && !scene.imageUrl ? 'border-red-300' : 'border-gray-200'}`}>
                              {scene.imageUrl ? (
                                  <img src={scene.imageUrl} alt="Scene" className="w-full h-full object-cover" />
                              ) : (
                                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                                      {scene.isGeneratingImage ? <Loader2 className="animate-spin text-purple-500" /> : <ImageIcon size={24} />}
                                  </div>
                              )}
                              
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/image:opacity-100 transition-opacity flex items-center justify-center">
                                  <button 
                                      onClick={() => handleGenerateImage(scene)}
                                      disabled={scene.isGeneratingImage}
                                      className="p-2 bg-white rounded-full text-gray-900 hover:scale-110 transition-transform"
                                      title="Regenerate Image"
                                  >
                                      <RefreshCw size={16} className={scene.isGeneratingImage ? "animate-spin" : ""} />
                                  </button>
                              </div>
                          </div>
                          <div className="flex justify-between items-center px-1">
                               <span className="text-[10px] text-gray-400">{imageStyle}</span>
                               <div className="flex items-center gap-1">
                                   {referenceImage && <User size={8} className="text-purple-600" title="Ref. Imagem ativa"/>}
                                   {imageModel === 'pro' && <span className="text-[10px] text-amber-600 bg-amber-50 px-1 rounded flex items-center gap-0.5"><Crown size={8}/> Pro</span>}
                               </div>
                          </div>
                      </div>
                  </div>
              ))}
              
              {scenes.length === 0 && (
                  <div className="h-64 flex items-center justify-center text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-xl">
                      Nenhuma cena criada. Volte para "Roteiro".
                  </div>
              )}
          </div>
      </div>
    );
};

export default ScenesView;