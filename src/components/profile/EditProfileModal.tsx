import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Check, Upload, Lock, Loader2, Trash2 } from 'lucide-react';
import { UserProfile, VisibilityLevel, UserVisibilitySettings } from '../../types';
import { yomiStorage } from '../../services/storage';
import { yomiFirestore } from '../../services/yomiFirestore';
import { useAuth } from '../../hooks/useAuth';
import { validateBrazilianPhone, formatBrazilianPhone } from '../../utils/validation';
import { compressImageToDataUrl } from '../../utils/imageCompress';
import { toast } from '../ui/toaster';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  onUpdated: (updated: UserProfile) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  user,
  onUpdated,
}) => {
  const auth = useAuth();
  const [firstName, setFirstName] = useState(auth.profile?.first_name || user.name.split(' ')[0] || '');
  const [lastName, setLastName] = useState(auth.profile?.last_name || user.name.split(' ').slice(1).join(' ') || '');
  const [phone, setPhone] = useState(auth.profile?.phone || '');
  const [bio, setBio] = useState(auth.profile?.bio || user.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(auth.profile?.avatar_url || user.avatar_url || '');
  const [bannerUrl, setBannerUrl] = useState(auth.profile?.banner_url || user.banner_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isPrivate, setIsPrivate] = useState(user.is_private || false);
  const [visibilitySettings, setVisibilitySettings] = useState<UserVisibilitySettings>(
    user.visibility_settings || {
      activity: 'PUBLIC',
      library: 'PUBLIC',
      stats: 'PUBLIC',
      history: 'PUBLIC',
      reviews: 'PUBLIC',
      followers: 'PUBLIC',
    },
  );
  const [activeTab, setActiveTab] = useState<'INFO' | 'PRIVACY'>('INFO');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const url = await yomiFirestore.uploadUserAvatar(file);
      setAvatarUrl(url);
      toast.success('Foto de perfil enviada!');
    } catch {
      try {
        const localUrl = await compressImageToDataUrl(file, 320, 320, 0.82);
        setAvatarUrl(localUrl);
        toast.info('Foto aplicada localmente. Publique as regras do Firebase Storage para sincronizar na nuvem.');
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar foto de perfil.');
      }
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    setErrorMsg(null);
    try {
      const url = await yomiFirestore.uploadUserBanner(file);
      setBannerUrl(url);
      toast.success('Foto de capa enviada!');
    } catch {
      try {
        const localUrl = await compressImageToDataUrl(file, 1280, 480, 0.8);
        setBannerUrl(localUrl);
        toast.info('Capa aplicada localmente. Publique as regras do Firebase Storage para sincronizar na nuvem.');
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar foto de capa.');
      }
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const safeFirst = firstName.trim() || auth.profile?.first_name || auth.profile?.username || 'Leitor';
    const safeLast = lastName.trim();
    const fullName = [safeFirst, safeLast].filter(Boolean).join(' ');

    const isAdminOwner = auth.isOwnerEmailMatch || auth.role === 'OWNER';
    let formattedPhone = '';
    if (phone.trim()) {
      const phoneCheck = validateBrazilianPhone(phone);
      if (!phoneCheck.valid) {
        setErrorMsg(phoneCheck.error || 'Telefone inválido.');
        return;
      }
      formattedPhone = phoneCheck.formatted;
    }

    setSaving(true);
    try {
      const cleanAvatar = avatarUrl.trim();
      const cleanBanner = bannerUrl.trim();
      const remoteAvatar = !cleanAvatar || /^https?:\/\//i.test(cleanAvatar) ? cleanAvatar : auth.profile?.avatar_url || '';
      const remoteBanner = !cleanBanner || /^https?:\/\//i.test(cleanBanner) ? cleanBanner : auth.profile?.banner_url || '';

      let syncedCloud = true;
      try {
        await yomiFirestore.updateOwnProfile({
          firstName: safeFirst,
          lastName: safeLast,
          phone: formattedPhone,
          bio: bio.trim(),
          avatarUrl: /^https?:\/\//i.test(remoteAvatar) ? remoteAvatar : '',
          bannerUrl: /^https?:\/\//i.test(remoteBanner) ? remoteBanner : '',
          isOwner: isAdminOwner,
        });
      } catch {
        syncedCloud = false;
      }

      auth.patchProfileLocal({
        first_name: safeFirst,
        last_name: safeLast,
        full_name: fullName,
        phone: formattedPhone,
        bio: bio.trim(),
        avatar_url: cleanAvatar,
        banner_url: cleanBanner,
      });

      const updated = yomiStorage.updateUserProfile(user.id, {
        name: fullName,
        bio: bio.trim(),
        avatar_url: cleanAvatar,
        banner_url: cleanBanner,
        is_private: isPrivate,
        visibility_settings: visibilitySettings,
      });

      onUpdated(updated);
      setSaveSuccess(true);
      if (syncedCloud) {
        toast.success('Perfil atualizado!');
      } else {
        toast.info('Alterações salvas neste dispositivo. Publique as regras do Firebase para sincronizar na nuvem.');
      }
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 450);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar as alterações.');
    } finally {
      setSaving(false);
    }
  };

  const updateVisibilityField = (field: keyof typeof visibilitySettings, val: VisibilityLevel) => {
    setVisibilitySettings((prev) => ({
      ...prev,
      [field]: val,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07040C]/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="bg-[var(--color-surface)]/95 border border-[var(--color-border)] rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden font-sans text-[var(--color-text)]"
      >
        <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-wide text-[var(--color-text)]">
              Editar Perfil do Leitor
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Personalize sua presença, telefone, biografia e privacidade no NANQUIM
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex border-b border-[var(--color-border)] px-6 bg-[var(--color-background)]/40 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('INFO')}
            className={`py-3 px-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'INFO'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            Dados & Identidade
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PRIVACY')}
            className={`py-3 px-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'PRIVACY'
                ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            Privacidade & Visibilidade
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {activeTab === 'INFO' && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-[var(--color-border)] bg-gradient-to-br from-[var(--color-purple)] to-[var(--color-primary)] flex items-center justify-center text-white font-display font-bold text-xl shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={firstName} className="w-full h-full object-cover" />
                  ) : (
                    <span>{(auth.profile?.username || firstName || 'Y')[0].toUpperCase()}</span>
                  )}
                </div>

                <div className="flex-1 space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)]">
                    Foto de Perfil (opcional · PNG, JPEG ou WebP até 5 MB)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-primary)] text-xs font-medium cursor-pointer transition-colors">
                      {uploadingAvatar ? (
                        <Loader2 size={14} className="animate-spin text-[var(--color-primary)]" />
                      ) : (
                        <Upload size={14} className="text-[var(--color-primary)]" />
                      )}
                      <span>{uploadingAvatar ? 'Enviando...' : avatarUrl ? 'Trocar foto' : 'Escolher foto'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarUpload}
                        className="hidden"
                        disabled={uploadingAvatar}
                      />
                    </label>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs cursor-pointer transition-colors"
                      >
                        <Trash2 size={13} />
                        Remover foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--color-text-muted)]">
                  Foto de Capa (opcional · PNG, JPEG ou WebP até 8 MB)
                </label>
                <div className="relative h-24 w-full rounded-xl overflow-hidden border border-[var(--color-border)] bg-gradient-to-br from-[var(--color-background)] via-[var(--color-surface-elevated)] to-[var(--color-manhwa)]/45">
                  {bannerUrl ? (
                    <img src={bannerUrl} alt="Prévia da capa" className="w-full h-full object-cover object-center" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[11px] text-[var(--color-text-muted)]">
                      Nenhuma imagem de capa selecionada
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-primary)] text-xs font-medium cursor-pointer transition-colors">
                    {uploadingBanner ? (
                      <Loader2 size={14} className="animate-spin text-[var(--color-primary)]" />
                    ) : (
                      <Upload size={14} className="text-[var(--color-primary)]" />
                    )}
                    <span>{uploadingBanner ? 'Enviando...' : bannerUrl ? 'Trocar capa' : 'Escolher capa'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleBannerUpload}
                      className="hidden"
                      disabled={uploadingBanner}
                    />
                  </label>
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => setBannerUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs cursor-pointer transition-colors"
                    >
                      <Trash2 size={13} />
                      Remover capa
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Nome</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">Sobrenome (opcional)</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Opcional"
                    className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Apelido Público (Imutável após registro)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs text-[var(--color-text-muted)] font-mono">@</span>
                  <input
                    type="text"
                    readOnly
                    value={auth.profile?.username || user.username}
                    className="w-full text-xs pl-7 pr-3 py-2 font-mono rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]/50 text-[var(--color-text-muted)] cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Telefone Celular (BR — opcional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatBrazilianPhone(e.target.value))}
                  placeholder="Opcional"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Biografia do Leitor
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Compartilhe seus gêneros favoritos ou estilo de leitura..."
                  maxLength={240}
                  className="w-full text-xs p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
                />
                <span className="text-[11px] text-[var(--color-text-muted)] text-right block">
                  {bio.length}/240 caracteres
                </span>
              </div>
            </div>
          )}

          {activeTab === 'PRIVACY' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)]/60 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Lock size={15} className="text-amber-400" />
                    <span className="text-xs font-bold">Perfil Fechado (Conta Privada)</span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                    Restringe suas listas públicas e estatísticas visíveis a seguidores aprovados. E-mail e telefone sempre permanecem privados.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--color-primary)] cursor-pointer mt-1"
                />
              </div>

              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Visibilidade Individual de Módulos
                </h4>

                {[
                  { key: 'library' as const, label: 'Biblioteca & Obras Lendo' },
                  { key: 'stats' as const, label: 'Estatísticas & Horas Lidas' },
                  { key: 'activity' as const, label: 'Linha do Tempo de Atividades' },
                  { key: 'followers' as const, label: 'Lista de Seguidores e Seguindo' },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between py-2 border-b border-[var(--color-border)] text-xs"
                  >
                    <span className="font-medium">{item.label}</span>
                    <select
                      value={visibilitySettings[item.key]}
                      onChange={(e) => updateVisibilityField(item.key, e.target.value as VisibilityLevel)}
                      className="text-xs py-1 px-2 rounded border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                    >
                      <option value="PUBLIC">Público</option>
                      <option value="FOLLOWERS">Apenas Seguidores</option>
                      <option value="PRIVATE">Somente Eu</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingAvatar || uploadingBanner}
              className="px-5 py-2 text-xs font-semibold rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white transition-opacity flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saveSuccess ? (
                <>
                  <Check size={14} className="text-white" />
                  Salvo!
                </>
              ) : saving ? (
                'Salvando...'
              ) : (
                'Salvar Alterações'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
