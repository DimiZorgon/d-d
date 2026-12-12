/**
 * @file MapExplorer.tsx
 * Navigateur de fichiers (arborescence) permettant au MD de choisir une carte hébergée.
 */
"use client";
import React, { useState, useEffect } from "react";

/**
 * Explorateur de cartes communiquant avec l'API `/api/maps`.
 *
 * @param props.onSelectMap - Callback exécuté quand une carte est choisie (renvoie {url, gridX, gridY}).
 * @param props.onCancel - Callback fermant l'explorateur sans choix.
 * @returns Composant de navigation de dossiers et sélection.
 */
export default function MapExplorer({ onSelectMap, onCancel }: any) {
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [previewMap, setPreviewMap] = useState<any>(null);
  const folderParam = currentPath.join('/');
  const isLoading = loadedPath !== folderParam;

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/maps?folder=${encodeURIComponent(folderParam)}`)
      .then(res => {
        if (!res.ok) throw new Error(`Chargement des cartes impossible (${res.status}).`);
        return res.json();
      })
      .then(data => {
        if (cancelled) return;
        if (Array.isArray(data)) setItems(data);
        else setItems([]);
        setLoadError(false);
        setLoadedPath(folderParam);
      })
      .catch(() => {
        if (cancelled) return;
        setItems([]);
        setLoadError(true);
        setLoadedPath(folderParam);
      });

    return () => {
      cancelled = true;
    };
  }, [folderParam]);

  // Si setItems([]) est appelé, items est vide, filter() marche quand même !
  const folders = items.filter(i => i.isFolder);
  const files = items.filter(i => !i.isFolder);

  return (
    <div className="flex flex-col md:flex-row h-[75vh] bg-stone-900 border border-stone-800 rounded-3xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.6)] animate-in zoom-in-95">

      {/* ZONE EXPLORATEUR (Gauche) */}
      <div className="flex-1 flex flex-col border-r border-stone-800">

        <div className="bg-stone-950 p-5 border-b border-stone-900 flex items-center gap-3 overflow-x-auto whitespace-nowrap shadow-inner">
          <button data-testid="btn-mapexplorer-1" onClick={() => setCurrentPath([])} className="text-stone-500 hover:text-amber-500 font-black uppercase tracking-widest text-[10px] transition-colors font-serif">
            🏠 Atlas des Mondes
          </button>
          {currentPath.map((folder, index) => (
            <React.Fragment key={index}>
              <span className="text-stone-700 font-black">/</span>
              <button data-testid="btn-mapexplorer-2" onClick={() => setCurrentPath(currentPath.slice(0, index + 1))} className="text-stone-400 hover:text-white font-serif italic text-xs transition-colors">
                {folder}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div data-testid="div-click-mapexplorer-6" className="p-6 overflow-y-auto flex-1 bg-stone-900/30 relative custom-scrollbar">
          {isLoading && (
            <div className="absolute inset-0 z-10 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center">
              <span data-testid="span-click-mapexplorer-8" className="animate-spin text-5xl">⏳</span>
            </div>
          )}
          {loadError && !isLoading && (
            <p role="alert" className="mb-4 text-sm text-red-400">
              Impossible de charger les cartes. Réessayez en changeant de dossier.
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {folders.map((folder, index) => (
              <div
                key={folder.path}
                onClick={() => setCurrentPath([...currentPath, folder.name])}
                className="cursor-pointer group bg-stone-800 hover:bg-stone-700 border border-stone-700 hover:border-red-900/50 rounded-2xl p-5 flex flex-col items-center justify-center gap-3 transition-all active:scale-95 shadow-lg" data-testid={`div-set-current-path-${folder.id || folder.name || index}`}
              >
                <span className="text-4xl group-hover:scale-110 group-hover:-rotate-3 transition-transform drop-shadow-md">📁</span>
                <span className="text-[10px] font-black tracking-widest text-center text-stone-400 uppercase w-full font-serif">{folder.name}</span>
              </div>
            ))}

            {files.map(file => (
              <div data-testid={`div-file-${file.id}`} 
                key={file.id}
                onClick={() => setPreviewMap(file)}
                onMouseEnter={() => setPreviewMap(file)}
                className={`cursor-pointer group rounded-2xl overflow-hidden border-2 transition-all shadow-xl active:scale-[0.98] ${previewMap?.id === file.id ? 'border-red-900 shadow-[0_0_30px_rgba(153,27,27,0.3)] ring-2 ring-red-900/20' : 'border-stone-800 hover:border-stone-700'}`}
              >
                <div className="aspect-video bg-stone-950 relative overflow-hidden">
                  <img src={file.url} alt={file.name} className="w-full h-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 to-transparent"></div>
                </div>
                <div className="p-3 bg-stone-900">
                  <p className="text-[10px] font-black text-amber-50 truncate uppercase tracking-tight font-serif">{file.name}</p>
                  <p className="text-[9px] text-stone-600 font-black uppercase tracking-widest mt-1">{file.gridX} x {file.gridY} cases</p>
                </div>
              </div>
            ))}

            {!isLoading && folders.length === 0 && files.length === 0 && (
              <div className="col-span-full text-center text-stone-700 py-16 italic font-serif">Cet atlas est vierge...</div>
            )}
          </div>
        </div>
      </div>

      {/* ZONE PRÉVISUALISATION (Droite) */}
      <div className="w-full md:w-96 bg-stone-950 flex flex-col shadow-[inset_1px_0_0_rgba(0,0,0,0.5)]">
        {previewMap ? (
          <>
            <div className="flex-1 p-8 flex flex-col gap-6 overflow-y-auto custom-scrollbar">
              <h3 className="text-2xl font-black text-amber-50 leading-tight font-serif uppercase tracking-tight drop-shadow-md">{previewMap.name}</h3>
              <div className="w-full rounded-2xl border border-stone-800 overflow-hidden relative shadow-2xl ring-4 ring-stone-900">
                <img src={previewMap.url} alt="Preview" className="w-full h-auto" />
              </div>
              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-5 text-sm flex justify-between items-center shadow-inner">
                <span className="text-[10px] font-black text-stone-500 uppercase tracking-widest font-serif">Étendue Tactique</span>
                <span className="font-serif font-black text-red-700 text-lg uppercase tracking-widest">{previewMap.gridX} <span className="text-stone-700">×</span> {previewMap.gridY}</span>
              </div>
            </div>
            <div className="p-6 bg-stone-900/50 border-t border-stone-950 flex flex-col gap-3">
              <button data-testid="btn-mapexplorer-3"
                onClick={() => onSelectMap(previewMap)}
                className="w-full py-4 bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black rounded-2xl shadow-2xl active:scale-95 transition-all text-[11px] uppercase tracking-[0.3em]"
              >
                Déployer cette Table
              </button>
              <button data-testid="btn-mapexplorer-4" onClick={onCancel} className="w-full py-2 text-stone-600 hover:text-stone-400 text-[10px] font-black uppercase tracking-widest font-serif transition-colors">
                Fermer l&apos;explorateur
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-stone-600">
            <span className="text-7xl mb-6 opacity-10 grayscale scale-110">🗺️</span>
            <p className="font-serif italic text-lg leading-relaxed">Parcourez vos parchemins et déballez une carte pour préparer l&apos;aventure.</p>
            <button data-testid="btn-mapexplorer-5" onClick={onCancel} className="mt-10 text-[10px] font-black uppercase tracking-widest hover:text-stone-300 transition-colors">Fermer</button>
          </div>
        )}
      </div>
    </div>
  );
}