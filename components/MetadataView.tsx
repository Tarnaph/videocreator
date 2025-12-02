import React, { useState } from 'react';
import { Tag, Sparkles, Loader2, Type, AlignLeft, Hash, RefreshCw } from 'lucide-react';
import { Scene, VideoMetadata } from '../types';
import { generateMetadata } from '../services/geminiService';

interface MetadataViewProps {
    scenes: Scene[];
}

const MetadataView: React.FC<MetadataViewProps> = ({ scenes }) => {
    const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const handleGenerate = async () => {
        if (scenes.length === 0) return;
        setIsGenerating(true);
        try {
            const result = await generateMetadata(scenes);
            if (result) setMetadata(result);
        } catch (e) {
            console.error(e);
            alert("Erro ao gerar metadados.");
        } finally {
            setIsGenerating(false);
        }
    };

    if (scenes.length === 0) {
        return (
            <div className="h-full flex items-center justify-center p-8">
                <div className="text-center text-gray-400 max-w-md">
                    <Tag size={48} className="mx-auto mb-4 opacity-20" />
                    <h3 className="text-lg font-semibold mb-2">Sem conteúdo para analisar</h3>
                    <p className="text-sm">Gere um roteiro e cenas primeiro para que a IA possa criar títulos e tags otimizados para você.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="h-full p-8 overflow-y-auto">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Metadados & SEO</h2>
            
            {!metadata && !isGenerating ? (
                <div className="bg-purple-50 border border-purple-100 rounded-xl p-8 text-center">
                    <Sparkles className="w-12 h-12 text-purple-500 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-purple-900 mb-2">Otimize seu Vídeo</h3>
                    <p className="text-purple-700 mb-6 max-w-md mx-auto">
                        Deixe a IA analisar seu roteiro para criar títulos chamativos, descrições envolventes e hashtags virais para YouTube e TikTok.
                    </p>
                    <button 
                        onClick={handleGenerate}
                        className="bg-purple-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-purple-700 transition-colors shadow-md"
                    >
                        Gerar Metadados com IA
                    </button>
                </div>
            ) : isGenerating ? (
                 <div className="h-64 flex flex-col items-center justify-center space-y-4">
                    <Loader2 size={40} className="animate-spin text-purple-600" />
                    <span className="text-gray-500 font-medium">Analisando roteiro e tendências...</span>
                 </div>
            ) : (
                <div className="space-y-6 animate-fade-in">
                     <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <label className="flex items-center gap-2 text-sm font-bold text-gray-700 uppercase mb-3">
                            <Type size={16} /> Título Sugerido
                        </label>
                        <div className="relative group">
                            <input 
                                type="text" 
                                value={metadata?.title} 
                                onChange={(e) => setMetadata(prev => prev ? {...prev, title: e.target.value} : null)}
                                className="w-full text-xl font-bold text-gray-900 border-b-2 border-gray-100 focus:border-purple-500 outline-none py-2 bg-transparent"
                            />
                            <button 
                                onClick={() => navigator.clipboard.writeText(metadata?.title || '')}
                                className="absolute right-2 top-2 p-2 bg-gray-100 rounded-md text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity hover:text-purple-600"
                                title="Copiar"
                            >
                                <AlignLeft size={16} />
                            </button>
                        </div>
                     </div>

                     <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <label className="flex items-center gap-2 text-sm font-bold text-gray-700 uppercase mb-3">
                            <AlignLeft size={16} /> Descrição
                        </label>
                        <textarea 
                            value={metadata?.description} 
                            onChange={(e) => setMetadata(prev => prev ? {...prev, description: e.target.value} : null)}
                            rows={6}
                            className="w-full text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-4 focus:ring-2 focus:ring-purple-500 outline-none resize-none"
                        />
                     </div>

                     <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <label className="flex items-center gap-2 text-sm font-bold text-gray-700 uppercase mb-3">
                            <Hash size={16} /> Hashtags
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {metadata?.hashtags.map((tag, i) => (
                                <span key={i} className="px-3 py-1.5 bg-blue-50 text-blue-600 rounded-full text-sm font-medium border border-blue-100">
                                    {tag}
                                </span>
                            ))}
                        </div>
                     </div>

                     <div className="flex justify-end">
                        <button 
                            onClick={handleGenerate}
                            className="flex items-center gap-2 text-gray-500 hover:text-purple-600 transition-colors px-4 py-2"
                        >
                            <RefreshCw size={16} /> Gerar Novamente
                        </button>
                     </div>
                </div>
            )}
        </div>
    );
};

export default MetadataView;