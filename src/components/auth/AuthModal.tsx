import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, ShieldCheck, Check, AlertCircle, Loader2, LogOut, Camera } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { yomiFirestore } from '../../services/yomiFirestore';
import { formatBrazilianPhone, validateBrazilianPhone, validateUsername } from '../../utils/validation';
import { compressImageToDataUrl } from '../../utils/imageCompress';
import { toast } from '../ui/toaster';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  notice?: string | null;
  allowNewRegistrations?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  notice,
  allowNewRegistrations = true,
}) => {
  const { user, needsRegistration, isVisitor, signInWithGoogle, completeRegistration, signOut } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.displayName && !firstName && !lastName) {
      const parts = user.displayName.trim().split(/\s+/);
      setFirstName(parts[0] || '');
      setLastName(parts.slice(1).join(' ') || '');
    }
    if (user?.photoURL && !avatarUrl) {
      setAvatarUrl(user.photoURL);
    }
  }, [user, firstName, lastName, avatarUrl]);

  useEffect(() => {
    if (isOpen && user && !isVisitor && !needsRegistration) {
      onClose();
    }
  }, [isOpen, user, isVisitor, needsRegistration, onClose]);

  useEffect(() => {
    const check = validateUsername(username);
    if (!check.valid || !user || !needsRegistration) {
      setUsernameAvailable(null);
      return;
    }
    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const ok = await yomiFirestore.isUsernameAvailable(check.normalized);
        setUsernameAvailable(ok);
      } catch {
        setUsernameAvailable(null);
      } finally {
        setCheckingUsername(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [username, user, needsRegistration]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      toast.success('Conta Google conectada!');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao autenticar com o Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const uCheck = validateUsername(username);
    if (!uCheck.valid) {
      setErrorMsg(uCheck.error || 'Apelido inválido.');
      return;
    }
    let formattedPhone = '';
    if (phone.trim()) {
      const pCheck = validateBrazilianPhone(phone);
      if (!pCheck.valid) {
        setErrorMsg(pCheck.error || 'Telefone inválido.');
        return;
      }
      formattedPhone = pCheck.formatted;
    }

    setSubmitting(true);
    try {
      const isRemoteAvatar = /^https?:\/\//i.test(avatarUrl.trim());
      await completeRegistration({
        firstName: firstName.trim() || uCheck.normalized,
        lastName: lastName.trim(),
        username: uCheck.normalized,
        phone: formattedPhone,
        avatarUrl: isRemoteAvatar ? avatarUrl.trim() : '',
      });
      toast.success('Bem-vindo ao NANQUIM! Cadastro concluído.');
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir seu cadastro.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const url = await yomiFirestore.uploadUserAvatar(file);
      setAvatarUrl(url);
      toast.success('Foto carregada!');
    } catch {
      try {
        const localUrl = await compressImageToDataUrl(file, 320, 320, 0.82);
        setAvatarUrl(localUrl);
        toast.info('Prévia aplicada localmente. Você pode concluir e sincronizar depois.');
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar foto.');
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07040C]/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md rounded-2xl bg-[var(--color-surface)]/95 border border-[var(--color-border)] shadow-2xl overflow-hidden text-[var(--color-text)]"
      >
        <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-wide text-[var(--color-text)]">
              {needsRegistration && user ? 'Complete seu Cadastro NANQUIM' : 'Entrar no NANQUIM'}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {needsRegistration && user
                ? 'Escolha seu @apelido público único para desbloquear o leitor.'
                : 'Acesso exclusivo via conta Google verificada'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {notice && (
            <div className="p-3 rounded-xl bg-[var(--color-manhwa)]/20 border border-[var(--color-manhwa)]/40 text-xs text-[#E4D1FF]">
              {notice}
            </div>
          )}

          {!allowNewRegistrations && needsRegistration && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-400" />
              <span>
                Novos cadastros de leitores estão temporariamente pausados pela administração. Se você possui um convite editorial ativo, ainda pode concluir seu registro abaixo.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!user || !needsRegistration ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2 text-xs text-[var(--color-text-muted)]">
                <div className="flex items-center gap-2 font-semibold text-[var(--color-text)]">
                  <ShieldCheck size={16} className="text-[var(--color-primary)]" />
                  Leitura sincronizada e segura
                </div>
                <p className="leading-relaxed">
                  Visitantes podem explorar o catálogo livremente. Para abrir capítulos, salvar notas privadas, avaliar obras e comentar, entre com sua conta Google.
                </p>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleLogin()}
                className="btn-yomi-primary w-full py-3 px-4 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2.5 shadow-lg cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-white text-[var(--color-background)] font-bold text-xs flex items-center justify-center">
                    G
                  </span>
                )}
                <span>{submitting ? 'Conectando...' : 'Continuar com Google'}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div className="p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between text-xs">
                <div className="min-w-0">
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-muted)]">
                    E-mail Google verificado
                  </span>
                  <span className="font-semibold truncate block">{user.email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0 ml-2"
                >
                  <LogOut size={13} /> Trocar
                </button>
              </div>

              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]">
                <div className="relative shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Foto de perfil"
                      className="w-14 h-14 rounded-xl object-cover border border-[var(--color-border)]"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[var(--color-manhwa)] to-[var(--color-primary)] flex items-center justify-center text-white font-display text-xl font-bold">
                      {(username || firstName || 'Y')[0].toUpperCase()}
                    </div>
                  )}
                  <label
                    title="Adicionar foto de perfil (opcional)"
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white flex items-center justify-center cursor-pointer shadow"
                  >
                    {uploadingAvatar ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleSignupAvatar}
                      disabled={uploadingAvatar}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-xs font-semibold text-[var(--color-text)]">Foto de perfil (opcional)</span>
                  <span className="block text-[11px] text-[var(--color-text-muted)]">
                    PNG, JPEG ou WebP até 5 MB. Você pode trocar depois no perfil.
                  </span>
                </div>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    Remover
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="João"
                    className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                    Sobrenome (opcional)
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Opcional"
                    className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Apelido Público (@username — único e imutável)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-mono text-[var(--color-text-muted)]">@</span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    placeholder="leitor_yomi"
                    minLength={3}
                    maxLength={24}
                    className="w-full text-xs pl-7 pr-8 py-2.5 font-mono rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                  {checkingUsername && (
                    <Loader2 size={14} className="animate-spin absolute right-3 top-3 text-[var(--color-text-muted)]" />
                  )}
                  {!checkingUsername && usernameAvailable === true && (
                    <Check size={14} className="absolute right-3 top-3 text-emerald-400" />
                  )}
                </div>
                {usernameAvailable === false && (
                  <p className="text-[11px] text-rose-400 mt-1">Este @apelido já está em uso.</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-muted)] mb-1">
                  Telefone Celular (Brasil — opcional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatBrazilianPhone(e.target.value))}
                  placeholder="Opcional"
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || uploadingAvatar || usernameAvailable === false}
                className="w-full py-3 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 size={15} className="animate-spin" />}
                <span>{submitting ? 'Finalizando...' : 'Concluir Cadastro e Ler'}</span>
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};
