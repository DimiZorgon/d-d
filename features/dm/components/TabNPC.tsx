/**
 * @file TabNPC.tsx
 * Panneau de gestion des Personnages Non Joueurs (PNJ) pour le Maître de Jeu.
 */
import React, { useState } from "react";
import TOKEN_INDEX from "../../../lib/token_index.json";
import { supabase } from "../../../lib/supabaseClient";
import MapExplorer from "./MapExplorer";
import { migrateMapState } from "../../../lib/mapStateUtils";

function createNpcId(): string {
  return `npc-${crypto.randomUUID()}`;
}

export default function TabNPC({ campaign, setCampaign, id }: any) {
  const [showCreator, setShowCreator] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isMapExplorerOpen, setIsMapExplorerOpen] = useState(false);
  const [speakingAs, setSpeakingAs] = useState<string | null>(null);
  const [npcMessage, setNpcMessage] = useState("");

  const [npcForm, setNpcForm] = useState({
    name: "",
    firstname: "",
    type: "",
    background: "",
    origin: "",
    utility: "",
    public_message: "",
    map_url: "",
    map_name: "",
    map_id: "",
    image_url: ""
  });

  const [showTokenGallery, setShowTokenGallery] = useState(false);
  const [galleryPage, setGalleryPage] = useState(0);
  const TOKENS_PER_PAGE = 48;

  const npcs = campaign?.npcs || [];
  const multiMap = migrateMapState(campaign?.map_state);
  const preparedMaps = multiMap.maps || [];

  const handleSaveNPC = async () => {
    if (!npcForm.name) return alert("Le nom du PNJ est obligatoire.");

    let updatedNpcs = [...npcs];

    if (editingId) {
      updatedNpcs = updatedNpcs.map(n => n.id === editingId ? { ...npcForm, id: editingId } : n);
    } else {
      updatedNpcs.push({ ...npcForm, id: createNpcId() });
    }

    const { error } = await supabase.from("campaigns").update({ npcs: updatedNpcs }).eq("id", id);
    if (error) {
      alert("Erreur lors de la sauvegarde : " + error.message);
    } else {
      setCampaign({ ...campaign, npcs: updatedNpcs });
      setShowCreator(false);
      setEditingId(null);
      resetForm();
    }
  };

  const handleDeleteNPC = async (npcId: string) => {
    if (!window.confirm("Supprimer ce PNJ ?")) return;
    const updatedNpcs = npcs.filter((n: any) => n.id !== npcId);

    const { error } = await supabase.from("campaigns").update({ npcs: updatedNpcs }).eq("id", id);
    if (!error) {
      setCampaign({ ...campaign, npcs: updatedNpcs });
    }
  };

  const handleSpeakAsNPC = async (npc: any) => {
    if (!npcMessage.trim()) return;
    const fullName = npc.firstname ? `${npc.firstname} ${npc.name}` : npc.name;
    const msg = `🎭 **${fullName}** dit : "${npcMessage.trim()}"`;
    await supabase.from('campaign_logs').insert({ campaign_id: id, message: msg });
    setSpeakingAs(null);
    setNpcMessage("");
  };

  const resetForm = () => {
    setNpcForm({
      name: "",
      firstname: "",
      type: "",
      background: "",
      origin: "",
      utility: "",
      public_message: "",
      map_url: "",
      map_name: "",
      map_id: "",
      image_url: ""
    });
  };

  const openEditor = (npc: any) => {
    setNpcForm(npc);
    setEditingId(npc.id);
    setShowCreator(true);
  };

  // Pagination galerie tokens
  const totalTokens = TOKEN_INDEX.length;
  const totalPages = Math.ceil(totalTokens / TOKENS_PER_PAGE);
  const currentTokens = TOKEN_INDEX.slice(galleryPage * TOKENS_PER_PAGE, (galleryPage + 1) * TOKENS_PER_PAGE);

  return (
    <div className="h-full flex flex-col font-sans">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-3xl font-black font-serif text-amber-500 tracking-widest uppercase mb-1">Carnet de Contacts</h2>
          <p className="text-stone-400 text-sm">Gestion des Personnages Non Joueurs (PNJ)</p>
        </div>
        <button data-testid="btn-tabnpc-1"
          onClick={() => { resetForm(); setEditingId(null); setShowCreator(!showCreator); }}
          className="bg-amber-700 hover:bg-amber-600 border border-amber-900 text-stone-950 font-black px-6 py-3 rounded-lg shadow-lg uppercase text-xs tracking-widest transition-transform active:scale-95"
        >
          {showCreator ? "Fermer l'éditeur" : "+ Nouveau PNJ"}
        </button>
      </div>

      {showCreator ? (
        <div className="bg-stone-900 border border-stone-800 rounded-xl p-6 shadow-2xl overflow-y-auto">
          <h3 className="text-xl font-bold font-serif text-amber-500 mb-4 border-b border-stone-800 pb-2">
            {editingId ? "Modifier le PNJ" : "Créer un nouveau PNJ"}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-4">
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Prénom</label>
                  <input data-testid="input-tabnpc-13" type="text" value={npcForm.firstname} onChange={e => setNpcForm({ ...npcForm, firstname: e.target.value })} className="w-full bg-stone-950 border border-stone-800 text-amber-100 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors" placeholder="Ex: Bob" />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Nom *</label>
                  <input data-testid="input-tabnpc-14" type="text" value={npcForm.name} onChange={e => setNpcForm({ ...npcForm, name: e.target.value })} className="w-full bg-stone-950 border border-stone-800 text-amber-100 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors" placeholder="Ex: l'Aubergiste" required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Type / Rôle</label>
                <input data-testid="input-tabnpc-15" type="text" value={npcForm.type} onChange={e => setNpcForm({ ...npcForm, type: e.target.value })} className="w-full bg-stone-950 border border-stone-800 text-amber-100 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors" placeholder="Ex: Marchand, Garde, Quêteur..." />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Origine / Race</label>
                <input data-testid="input-tabnpc-16" type="text" value={npcForm.origin} onChange={e => setNpcForm({ ...npcForm, origin: e.target.value })} className="w-full bg-stone-950 border border-stone-800 text-amber-100 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors" placeholder="Ex: Humain de Waterdeep" />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Assigner à une Carte</label>
                <select data-testid="select-tabnpc-17"
                  value={npcForm.map_id || ""}
                  onChange={e => {
                    const mapId = e.target.value;
                    const map = preparedMaps.find(m => m.id === mapId);
                    setNpcForm({ ...npcForm, map_id: mapId, map_url: map?.imageUrl || "", map_name: map?.name || "" });
                  }}
                  className="w-full bg-stone-950 border border-stone-800 text-amber-100 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors"
                >
                  <option value="">🌍 Global (Toujours afficher)</option>
                  {preparedMaps.map(m => (
                    <option key={m.id} value={m.id}>🗺️ {m.name}{m.id === multiMap.active_map_id ? ' (Active)' : ''}</option>
                  ))}
                </select>
                <p className="text-[10px] text-stone-500 mt-1">Si assigné, il n&apos;apparaîtra que lorsque cette carte est active.</p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Background</label>
                <textarea value={npcForm.background} onChange={e => setNpcForm({ ...npcForm, background: e.target.value })} rows={3} className="w-full bg-stone-950 border border-stone-800 text-stone-300 p-3 rounded focus:outline-none focus:border-amber-700 transition-colors resize-none" placeholder="L'histoire publique ou apparente du PNJ..."></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-red-800 uppercase mb-1">Info supplémentaires (md)</label>
                <textarea value={npcForm.utility} onChange={e => setNpcForm({ ...npcForm, utility: e.target.value })} rows={3} className="w-full bg-stone-950 border border-red-900/50 text-red-200 p-3 rounded focus:outline-none focus:border-red-700 transition-colors resize-none shadow-inner" placeholder="Notes privées, statistiques cachées, motivation secrète..."></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Message d&apos;interaction</label>
                <textarea value={npcForm.public_message} onChange={e => setNpcForm({ ...npcForm, public_message: e.target.value })} rows={2} className="w-full bg-stone-950 border border-emerald-900/50 text-emerald-100 p-3 rounded focus:outline-none focus:border-emerald-700 transition-colors resize-none shadow-inner" placeholder="Bonjour, étranger ! (Message envoyé dans le chat quand un joueur clique sur ce PNJ)"></textarea>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-500 uppercase mb-1">Apparence</label>
                <div className="flex items-center gap-4">
                  {npcForm.image_url ? (
                    <img src={npcForm.image_url} alt="Avatar" className="w-16 h-16 rounded-full border-2 border-stone-700 object-cover bg-stone-950" />
                  ) : (
                    <div className="w-16 h-16 rounded-full border-2 border-dashed border-stone-700 bg-stone-950 flex items-center justify-center text-stone-600 text-2xl">?</div>
                  )}
                  <button data-testid="btn-tabnpc-2" onClick={() => setShowTokenGallery(!showTokenGallery)} className="bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 px-4 py-2 rounded font-bold text-sm transition-colors">
                    {showTokenGallery ? "Fermer la Galerie" : "Choisir un Token R2"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {showTokenGallery && (
            <div className="mt-6 border-t border-stone-800 pt-6">
              <div className="flex justify-between items-center mb-4">
                <h4 className="text-sm font-bold text-amber-500">Galerie R2 Cloudflare</h4>
                <div className="flex gap-2 items-center">
                  <button data-testid="btn-tabnpc-3" disabled={galleryPage === 0} onClick={() => setGalleryPage(p => p - 1)} className="px-3 py-1 bg-stone-800 rounded disabled:opacity-50 text-xs font-bold">Précédent</button>
                  <span className="text-xs text-stone-400">Page {galleryPage + 1} / {totalPages}</span>
                  <button data-testid="btn-tabnpc-4" disabled={galleryPage === totalPages - 1} onClick={() => setGalleryPage(p => p + 1)} className="px-3 py-1 bg-stone-800 rounded disabled:opacity-50 text-xs font-bold">Suivant</button>
                </div>
              </div>
              <div className="grid grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2 max-h-64 overflow-y-auto p-2 bg-stone-950 rounded-lg border border-stone-800 shadow-inner">
                {currentTokens.map((filename: string) => {
                  const url = `/api/r2?key=tokens/${filename}`;
                  return (
                    <button data-testid="btn-tabnpc-5"
                      key={filename}
                      onClick={() => { setNpcForm({ ...npcForm, image_url: url }); setShowTokenGallery(false); }}
                      className={`relative aspect-square rounded-full border-2 transition-all hover:scale-110 overflow-hidden bg-stone-900 ${npcForm.image_url === url ? 'border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]' : 'border-stone-800 hover:border-stone-500'}`}
                      title={filename}
                    >
                      <img src={url} alt={filename} className="w-full h-full object-cover" loading="lazy" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-4 border-t border-stone-800 pt-4">
            <button data-testid="btn-tabnpc-6" onClick={() => { setShowCreator(false); resetForm(); setEditingId(null); }} className="text-stone-400 hover:text-stone-200 font-bold px-4 py-2">Annuler</button>
            <button data-testid="btn-tabnpc-7" onClick={handleSaveNPC} className="bg-amber-700 hover:bg-amber-600 text-stone-950 font-black px-8 py-2 rounded-lg shadow-lg">Sauvegarder</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 flex-1 overflow-y-auto pb-8">
          {npcs.length === 0 ? (
            <div className="col-span-full h-64 border-2 border-dashed border-stone-800 rounded-xl flex flex-col items-center justify-center text-stone-500">
              <span className="text-4xl mb-2 opacity-50">🎭</span>
              <p>Aucun PNJ enregistré dans cette campagne.</p>
            </div>
          ) : (
            npcs.map((npc: any) => {
              return (
                <div key={npc.id} className="bg-stone-900 border border-stone-800 rounded-xl p-5 shadow-xl flex flex-col gap-4 hover:border-amber-900/50 transition-colors group relative">

                  <div className="absolute top-2 right-2 flex gap-2">
                    <button data-testid="btn-tabnpc-8" onClick={() => openEditor(npc)} className="bg-stone-800 text-amber-500 p-2 rounded shadow hover:bg-stone-700 transition-colors" title="Modifier">✏️</button>
                    <button data-testid="btn-tabnpc-9" onClick={() => handleDeleteNPC(npc.id)} className="bg-stone-800 text-red-500 font-black p-2 rounded shadow hover:bg-stone-700 transition-colors" title="Supprimer">❌</button>
                  </div>

                  <div className="flex items-center gap-4">
                    {npc.image_url ? (
                      <img src={npc.image_url} alt={npc.name} className="w-16 h-16 rounded-full border-2 border-stone-700 object-cover bg-stone-950 shadow-inner" />
                    ) : (
                      <div className="w-16 h-16 rounded-full border-2 border-dashed border-stone-700 bg-stone-950 flex items-center justify-center text-stone-600 text-xl font-serif">?</div>
                    )}
                    <div>
                      <h3 className="text-xl font-bold font-serif text-amber-100 leading-tight">
                        {npc.firstname} {npc.name}
                      </h3>
                      <p className="text-xs text-stone-400 font-bold tracking-wider">{npc.type} {npc.origin ? `• ${npc.origin}` : ''}</p>
                    </div>
                  </div>

                  {npc.map_url ? (
                    <div className="text-[10px] uppercase font-bold text-stone-500 tracking-widest bg-stone-950 border border-stone-800 rounded px-2 py-1 self-start shadow-inner">
                      🗺️ Map: {npc.map_name || 'Assignée'}
                    </div>
                  ) : (
                    <div className="text-[10px] uppercase font-bold text-emerald-500 tracking-widest bg-emerald-950/20 border border-emerald-900/30 rounded px-2 py-1 self-start shadow-inner">
                      🗺️ Global (Toujours affiché)
                    </div>
                  )}

                  <div className="flex flex-col gap-2 flex-1">
                    {npc.background && (
                      <div className="bg-stone-950/50 p-3 rounded border border-stone-800/50 flex-1">
                        <span className="text-[10px] text-stone-500 uppercase font-bold mb-1 block">Background</span>
                        <p className="text-sm text-stone-300 italic">&quot;{npc.background}&quot;</p>
                      </div>
                    )}

                    {npc.utility && (
                      <div className="bg-red-950/20 p-3 rounded border border-red-900/30">
                        <span className="text-[10px] text-red-800 uppercase font-bold mb-1 block">Info supplémentaires (md)</span>
                        <p className="text-sm text-red-200/80">{npc.utility}</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-2 pt-4 border-t border-stone-800/50">
                    {speakingAs === npc.id ? (
                      <div className="flex flex-col gap-2">
                        <textarea 
                          value={npcMessage}
                          onChange={e => setNpcMessage(e.target.value)}
                          placeholder={`Parler en tant que ${npc.firstname || npc.name}...`}
                          className="w-full bg-stone-950 border border-emerald-900/50 text-emerald-100 p-2 text-sm rounded focus:outline-none focus:border-emerald-700 resize-none shadow-inner"
                          rows={2}
                          autoFocus
                          onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSpeakAsNPC(npc);
                            }
                          }}
                        />
                        <div className="flex justify-end gap-2 items-center">
                          <span className="text-[10px] text-stone-500 mr-auto italic">Entrée pour envoyer</span>
                          <button data-testid="btn-tabnpc-10" onClick={() => { setSpeakingAs(null); setNpcMessage(""); }} className="text-xs text-stone-500 hover:text-stone-300 transition-colors">Annuler</button>
                          <button data-testid="btn-tabnpc-11" onClick={() => handleSpeakAsNPC(npc)} className="bg-emerald-900 hover:bg-emerald-800 text-emerald-100 text-xs font-bold px-3 py-1.5 rounded transition-colors shadow-lg border border-emerald-800">Envoyer</button>
                        </div>
                      </div>
                    ) : (
                      <button data-testid="btn-tabnpc-12" onClick={() => { setSpeakingAs(npc.id); setNpcMessage(""); }} className="w-full bg-stone-950 border border-stone-800 hover:border-emerald-900/50 hover:bg-emerald-950/20 text-stone-500 hover:text-emerald-500 text-xs font-bold py-2 rounded transition-all flex justify-center items-center gap-2 shadow-inner">
                        <span>💬</span> Parler à travers ce PNJ
                      </button>
                    )}
                  </div>

                </div>
              );
            })
          )}
        </div>
      )}

      {isMapExplorerOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-stone-950/90 backdrop-blur-md animate-in fade-in transition-all">
          <div className="w-full max-w-6xl max-h-[90vh]">
            <MapExplorer
              onSelectMap={(map: any) => {
                setNpcForm({ ...npcForm, map_url: map.url, map_name: map.name });
                setIsMapExplorerOpen(false);
              }}
              onCancel={() => setIsMapExplorerOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
