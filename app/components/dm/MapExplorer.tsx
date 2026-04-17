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
  const [isLoading, setIsLoading] = useState(false);
  const [previewMap, setPreviewMap] = useState<any>(null);

  useEffect(() => {
    setIsLoading(true);
    const folderParam = currentPath.join('/');

    // Appel dynamique : on ne demande que le dossier actuel !
    fetch(`/api/maps?folder=${encodeURIComponent(folderParam)}`)
      .then(res => res.json())
      .then(data => {
        // SÉCURITÉ ANTI-CRASH : Si ce n'est pas un tableau, on met un tableau vide.
        if (Array.isArray(data)) setItems(data);
        else setItems([]);
        setIsLoading(false);
      })
      .catch(() => { setItems([]); setIsLoading(false); });
  }, [currentPath]);

  // Si setItems([]) est appelé, items est vide, filter() marche quand même !
  const folders = items.filter(i => i.isFolder);
  const files = items.filter(i => !i.isFolder);

  return (
    <div className="flex flex-col md:flex-row h-[70vh] bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-2xl">

      {/* ZONE EXPLORATEUR (Gauche) */}
      <div className="flex-1 flex flex-col border-r border-slate-700">

        <div className="bg-slate-950 p-4 border-b border-slate-800 flex items-center gap-2 overflow-x-auto whitespace-nowrap">
          <button onClick={() => setCurrentPath([])} className="text-slate-400 hover:text-white font-bold transition-colors">
            🏠 Cartes
          </button>
          {currentPath.map((folder, index) => (
            <React.Fragment key={index}>
              <span className="text-slate-600">/</span>
              <button onClick={() => setCurrentPath(currentPath.slice(0, index + 1))} className="text-slate-400 hover:text-white font-bold transition-colors">
                {folder}
              </button>
            </React.Fragment>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1 bg-slate-900/50 relative">
          {isLoading && (
            <div className="absolute inset-0 z-10 bg-slate-900/80 flex items-center justify-center">
              <span className="animate-spin text-5xl">⏳</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {folders.map(folder => (
              <div
                key={folder.path}
                onClick={() => setCurrentPath([...currentPath, folder.name])}
                className="cursor-pointer group bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-blue-500 rounded-lg p-4 flex flex-col items-center justify-center gap-2 transition-all"
              >
                <span className="text-4xl group-hover:scale-110 transition-transform">📁</span>
                <span className="text-xs font-bold text-center text-slate-300 truncate w-full">{folder.name}</span>
              </div>
            ))}

            {files.map(file => (
              <div
                key={file.id}
                onClick={() => setPreviewMap(file)}
                onMouseEnter={() => setPreviewMap(file)}
                className={`cursor-pointer group rounded-lg overflow-hidden border-2 transition-all ${previewMap?.id === file.id ? 'border-orange-500 shadow-[0_0_15px_rgba(249,115,22,0.4)]' : 'border-slate-700 hover:border-slate-500'}`}
              >
                <div className="aspect-video bg-slate-800 relative">
                  <img src={file.url} alt={file.name} className="w-full h-full object-cover" />
                </div>
                <div className="p-2 bg-slate-800">
                  <p className="text-[10px] font-bold text-slate-300 truncate">{file.name}</p>
                  <p className="text-[9px] text-slate-500">{file.gridX}x{file.gridY} cases</p>
                </div>
              </div>
            ))}

            {!isLoading && folders.length === 0 && files.length === 0 && (
              <div className="col-span-full text-center text-slate-500 py-10 italic">Dossier vide.</div>
            )}
          </div>
        </div>
      </div>

      {/* ZONE PRÉVISUALISATION (Droite) */}
      <div className="w-full md:w-80 bg-slate-950 flex flex-col">
        {previewMap ? (
          <>
            <div className="flex-1 p-4 flex flex-col gap-4 overflow-y-auto">
              <h3 className="text-xl font-black text-white leading-tight">{previewMap.name}</h3>
              <div className="w-full rounded-lg border border-slate-700 overflow-hidden relative shadow-lg">
                <img src={previewMap.url} alt="Preview" className="w-full h-auto" />
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded p-3 text-sm flex justify-between">
                <span className="text-slate-400">Dimensions :</span>
                <span className="font-mono text-orange-400 font-bold">{previewMap.gridX} × {previewMap.gridY}</span>
              </div>
            </div>
            <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col gap-2">
              <button
                onClick={() => onSelectMap(previewMap)}
                className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-black rounded-lg shadow-lg active:scale-95 transition-all"
              >
                VALIDER CETTE CARTE
              </button>
              <button onClick={onCancel} className="w-full py-2 text-slate-400 hover:text-white text-sm font-bold">
                Fermer l'explorateur
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-500">
            <span className="text-6xl mb-4 opacity-20">🗺️</span>
            <p>Survolez ou cliquez sur une carte pour la prévisualiser ici.</p>
            <button onClick={onCancel} className="mt-8 text-sm hover:text-slate-300 underline">Fermer</button>
          </div>
        )}
      </div>
    </div>
  );
}