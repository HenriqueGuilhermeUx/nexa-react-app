import InvestCreditPreview from './InvestCreditPreview.jsx';
import CryptoTaxReport from './CryptoTaxReport.jsx';
import NexaPremiumAgentics from './NexaPremiumAgentics.jsx';
import MayaAgenticsPlanningBenefit from './MayaAgenticsPlanningBenefit.jsx';
import NexaLifecycleCoach from './NexaLifecycleCoach.jsx';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  useCreateWallet,
  useLoginWithEmail,
  usePrivy,
  useWallets,
} from '@privy-io/react-auth';

const API_URL =
  import.meta.env.VITE_API_URL ||
  'https://nexa-backend-p2u0.onrender.com/api/v1';

const ACCESS_TOKEN_KEYS = ['nexa_access_token', 'nexa_token'];

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function readAccessToken() {
  for (const key of ACCESS_TOKEN_KEYS) {
    const sessionValue = sessionStorage.getItem(key);
    if (sessionValue) return sessionValue;
    const localValue = localStorage.getItem(key);
    if (localValue) return localValue;
  }
  return '';
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('nexa_user') || 'null');
  } catch {
    return null;
  }
}

function persistNexaSession(data) {
  const accessToken = String(data?.accessToken || data?.token || '').trim();
  if (!accessToken) throw new Error('A API não retornou um token de acesso.');

  for (const key of ACCESS_TOKEN_KEYS) {
    sessionStorage.setItem(key, accessToken);
    localStorage.setItem(key, accessToken);
  }

  if (data?.refreshToken) {
    localStorage.setItem('nexa_refresh_token', data.refreshToken);
  }
  if (data?.user) {
    localStorage.setItem('nexa_user', JSON.stringify(data.user));
  }

  return {accessToken, user: data?.user || null};
}

function clearNexaSession() {
  for (const key of ACCESS_TOKEN_KEYS) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  }
  localStorage.removeItem('nexa_refresh_token');
  localStorage.removeItem('nexa_user');
}

function extractError(data, fallback = 'Não foi possível concluir a solicitação.') {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  if (typeof data.message === 'string') return data.message;
  if (Array.isArray(data.message)) return data.message.join(', ');
  if (typeof data.error === 'string') return data.error;
  if (typeof data.response?.message === 'string') return data.response.message;
  return fallback;
}

async function apiFetch(path, token, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? {'Content-Type': 'application/json'} : {}),
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const error = new Error(extractError(data));
    error.status = response.status;
    error.code = data?.code || data?.message?.code || null;
    error.data = data;
    throw error;
  }

  return data;
}

function getPrivyEmail(user) {
  const direct = user?.email?.address;
  if (direct) return normalizeEmail(direct);
  const account = user?.linkedAccounts?.find(
    (item) => item?.type === 'email' && item?.address,
  );
  return normalizeEmail(account?.address);
}

function getEmbeddedWallet(wallets) {
  return (
    wallets.find(
      (wallet) =>
        wallet?.walletClientType === 'privy' ||
        wallet?.walletClientType === 'embedded' ||
        wallet?.connectorType === 'embedded',
    ) || null
  );
}

function getWalletId(wallet) {
  return String(
    wallet?.id || wallet?.walletId || wallet?.meta?.id || '',
  ).trim();
}

function shortenAddress(address) {
  if (!address) return 'Não vinculada';
  return `${address.slice(0, 7)}…${address.slice(-5)}`;
}


const WALLET_ACTION_KEY = 'nexa_wallet_action_v148';

function readWalletAction() {
  try {
    const raw = sessionStorage.getItem(WALLET_ACTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.type !== 'direct-transfer') return null;
    const receiverUsername = String(parsed.receiverUsername || '').replace(/^@/, '').trim();
    const amountUsdc = Number(parsed.amountUsdc);
    if (!receiverUsername || !(amountUsdc > 0)) return null;
    return {type: 'direct-transfer', receiverUsername, amountUsdc};
  } catch {
    return null;
  }
}

function clearWalletAction() {
  sessionStorage.removeItem(WALLET_ACTION_KEY);
}

async function walletProvider(wallet) {
  if (!wallet) throw new Error('Sua wallet Privy não está disponível neste navegador.');
  if (typeof wallet.getEthereumProvider === 'function') {
    return wallet.getEthereumProvider();
  }
  if (typeof wallet.getProvider === 'function') {
    return wallet.getProvider();
  }
  throw new Error('A wallet Privy não expôs o provedor de assinatura.');
}

async function sendPreparedTransaction(wallet, transaction) {
  const provider = await walletProvider(wallet);
  const expected = String(transaction?.from || wallet?.address || '').toLowerCase();
  const active = String(wallet?.address || '').toLowerCase();
  if (!expected || !active || expected !== active) {
    throw new Error('A wallet Privy ativa não corresponde à wallet vinculada à sua conta Nexa.');
  }

  const current = String(await provider.request({method: 'eth_chainId'})).toLowerCase();
  if (current !== '0x89' && current !== '137') {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{chainId: '0x89'}],
    });
  }

  const request = {
    from: transaction.from,
    to: transaction.to,
    data: transaction.data,
    value: transaction.value || '0x0',
  };
  if (transaction.gas) request.gas = transaction.gas;
  if (transaction.gasPrice) request.gasPrice = transaction.gasPrice;

  const hash = String(
    await provider.request({method: 'eth_sendTransaction', params: [request]}),
  ).trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
    throw new Error('A wallet não retornou um hash de transação válido.');
  }
  return hash;
}

function StatusPill({tone = 'neutral', children}) {
  return <span className={`status status-${tone}`}>{children}</span>;
}
function BrandLockup({portal = false}) {
  return (
    <a className="brand" href="https://trynexa.com.br" aria-label="Nexa Wallet">
      <img
        className="brand-icon"
        src={`${import.meta.env.BASE_URL}icon.svg`}
        alt=""
      />
      <span className="brand-copy">
        <span className="brand-wordmark">
          NEX<span>A</span>
        </span>
        <small>{portal ? 'WALLET · PORTAL' : 'WALLET'}</small>
      </span>
    </a>
  );
}


function NexaAuth({onAuthenticated}) {
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [waitlistDone, setWaitlistDone] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setMessage(mode === 'login' ? 'Entrando…' : 'Entrando na lista…');

    try {
      if (mode !== 'login') {
        // Abertura pausada: porta única é a lista de espera. Não cria
        // conta, não pede CPF/senha/documentos e não envolve depósito.
        if (!consent) {
          throw new Error('É preciso autorizar o uso dos seus dados para entrar na lista.');
        }
        const payload = {
          fullName: fullName.trim(),
          email: normalizeEmail(email),
          consent: true,
          consentVersion: 'waitlist-lgpd-v1',
          origin: 'portal-lista-espera',
        };
        const phoneDigits = phone.replace(/\D/g, '');
        if (phoneDigits) payload.phone = phoneDigits;
        await apiFetch('/waitlist', '', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        // Sucesso genérico: não revela se o e-mail já estava na lista.
        setWaitlistDone(true);
        setMessage('Você está na lista. Avisamos quando abrir — nenhuma conta foi criada e nada precisa ser depositado.');
        return;
      }

      const data = await apiFetch('/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({email: normalizeEmail(email), password}),
      });

      const session = persistNexaSession(data);
      setMessage('Conta confirmada. Preparando sua experiência Nexa…');
      onAuthenticated(session);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-copy">
        <BrandLockup />
        <StatusPill tone="info">Cripto sem complicação</StatusPill>
        <h1>Sua wallet. Seus ativos.</h1>
        <p>
          Dois bolsos. Uma conta. Preço na cara: Conta em reais para o dia a dia e Cofre em dólar digital guardado por você. Converter custa 3,99% (Premium: 2,99%), mínimo de R$ 150. A abertura de contas está pausada no momento, sem data prometida — novos clientes entram pela lista de espera, sem CPF, senha ou depósito.
        </p>
        <p>Por segurança, faça sua identificação somente pelos links oficiais. A Nexa nunca pede sua senha ou códigos de acesso por WhatsApp.</p>
        <p>Quem já tem conta continua acessando normalmente. Simule o preço sem login em trynexa.com.br/simulador.</p>
      </section>

      <form className="auth-card" onSubmit={submit}>
        <div className="segmented" role="tablist" aria-label="Acesso Nexa">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => setMode('login')}
          >
            Entrar
          </button>
          <button
            type="button"
            className={mode === 'waitlist' ? 'active' : ''}
            onClick={() => setMode('waitlist')}
          >
            Lista de espera
          </button>
        </div>

        <h2>{mode === 'login' ? 'Bem-vindo de volta' : 'Entre na lista de espera'}</h2>
        <p className="muted">
          {mode === 'login'
            ? 'Acesse sua Nexa Wallet com o mesmo e-mail do aplicativo.'
            : 'A abertura está pausada. Entrar na lista não cria conta, não pede CPF, senha ou documentos e não envolve depósito. Avisamos quando chegar a sua vez, sem data prometida.'}
        </p>

        {mode === 'waitlist' && (
          <>
            <label>
              Nome
              <input
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
              />
            </label>
            <label>
              Telefone (opcional)
              <input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                autoComplete="tel"
              />
            </label>
          </>
        )}

        <label>
          E-mail
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
          />
        </label>
        {mode === 'login' ? (
          <label>
            Senha
            <input
              required
              minLength={6}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </label>
        ) : (
          <label style={{display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44}}>
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              style={{width: 22, height: 22, marginTop: 2}}
            />
            <span>Autorizo o uso dos meus dados para entrar na lista e ser avisado da abertura.</span>
          </label>
        )}

        {mode === 'login' && (
          <p style={{margin: '0 0 12px', textAlign: 'right'}}>
            <a href="https://trynexa.com.br/recuperar-senha"
               style={{color: '#8dd3ff', textDecoration: 'underline', fontWeight: 600}}>
              Esqueci minha senha
            </a>
          </p>
        )}

        <button className="primary-button" disabled={submitting || (mode === 'waitlist' && waitlistDone)}>
          {submitting
            ? 'Só um instante…'
            : mode === 'login'
              ? 'Entrar'
              : waitlistDone
                ? 'Você está na lista'
                : 'Entrar na lista de espera'}
        </button>
        <p className="form-message" aria-live="polite">
          {message}
        </p>
      </form>
    </main>
  );
}

function WalletActivation({
  email,
  code,
  setCode,
  otpState,
  message,
  onConfirm,
  onResend,
  onSwitchPrivy,
  emailMismatch,
}) {
  return (
    <main className="center-page">
      <section className="activation-card">
        <div className="progress-ring">N</div>
        <StatusPill tone="info">Proteção da conta</StatusPill>
        <h1>Estamos preparando sua carteira</h1>
        <p>
          Enviamos um código para <strong>{email}</strong>. Essa confirmação
          acontece apenas na primeira ativação deste navegador.
        </p>

        {emailMismatch ? (
          <div className="notice notice-warning">
            Há outra sessão Privy neste navegador. Para proteger sua conta,
            precisamos usar o mesmo e-mail cadastrado na Nexa.
            <button className="secondary-button" onClick={onSwitchPrivy}>
              Usar meu e-mail Nexa
            </button>
          </div>
        ) : (
          <>
            <label className="otp-label">
              Código de confirmação
              <input
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 8))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
              />
            </label>
            <button
              className="primary-button"
              onClick={onConfirm}
              disabled={code.length < 4 || otpState === 'confirming'}
            >
              {otpState === 'confirming'
                ? 'Confirmando…'
                : 'Confirmar e continuar'}
            </button>
            <button
              className="text-button"
              onClick={onResend}
              disabled={otpState === 'sending'}
            >
              Reenviar código
            </button>
          </>
        )}

        <p className="form-message" aria-live="polite">
          {message}
        </p>
        <p className="security-note">
          A Nexa nunca pedirá chave privada ou frase-semente.
        </p>
      </section>
    </main>
  );
}

function WhatsAppSecurityEnrollment({session}) {
  const [availability, setAvailability] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let active = true;
    apiFetch('/auth/recovery-phone/status', session?.accessToken)
      .then((status) => {if (active) setAvailability(status);})
      .catch(() => {if (active) setAvailability(null);});
    return () => {active = false;};
  }, [session?.accessToken]);
  if (!availability?.enabled) return null;
  async function requestEnrollment(e) {
    e.preventDefault();
    setLoading(true); setNotice('Solicitando código de segurança…');
    try {
      const result = await apiFetch('/auth/recovery-phone/enroll/request', session.accessToken, {
        method: 'POST', body: JSON.stringify({currentPassword}),
      });
      setNotice(result.message || 'Confira o WhatsApp do telefone cadastrado.');
    } catch (error) {setNotice(error.message || 'Não foi possível verificar este telefone.');}
    finally {setLoading(false);setCurrentPassword('');}
  }
  async function verifyEnrollment(e) {
    e.preventDefault();
    setLoading(true);setNotice('Confirmando seu telefone…');
    try {
      const result = await apiFetch('/auth/recovery-phone/enroll/verify', session.accessToken, {
        method: 'POST', body: JSON.stringify({code}),
      });
      setAvailability({...availability,verified: true});
      setNotice(result.message || 'Telefone verificado.');
      setCode('');
    } catch (error) {setNotice(error.message || 'Código inválido ou expirado.');}
    finally {setLoading(false);}
  }
  return (
    <details className="hero-card" style={{marginBottom: 16}}>
      <summary>Segurança da conta · recuperar senha pelo WhatsApp</summary>
      {availability.verified ? (
        <p>Seu telefone cadastrado foi verificado para recuperação de senha. A Nexa nunca solicitará seus códigos por conversa com o Theo.</p>
      ) : (
        <>
          <p>Para ativar, confirme sua senha atual. Enviaremos um código ao telefone já cadastrado na Nexa. Não é possível mudar o destinatário aqui.</p>
          <form onSubmit={requestEnrollment}>
            <input type="password" required autoComplete="current-password" placeholder="Senha atual"
              value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
            <button className="secondary-button" disabled={loading}>Enviar código pelo WhatsApp</button>
          </form>
          <form onSubmit={verifyEnrollment}>
            <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
              placeholder="Código de 6 dígitos" value={code}
              onChange={e => setCode(e.target.value.replace(/[^0-9]/g,''))} />
            <button className="secondary-button" disabled={loading}>Confirmar telefone</button>
          </form>
        </>
      )}
      <p aria-live="polite">{notice}</p>
    </details>
  );
}

function Dashboard({session, user, profile, history, onRefresh, onLogout}) {
  const [consultantOpen, setConsultantOpen] = useState(false);
  const wallet = profile?.wallet || {};
  const isLegacy = Boolean(profile?.isLegacyBeta);
  const directReady = Boolean(profile?.directSettlementReady);
  const executable = Boolean(profile?.executable);

  return (
    <div className="portal-page">
      <header className="topbar">
        <BrandLockup portal />
        <div className="topbar-actions">
          <button className="secondary-button" onClick={onRefresh}>
            Atualizar
          </button>
          <button className="text-button" onClick={onLogout}>
            Sair
          </button>
        </div>
      </header>

      <main className="portal-content">
        <WhatsAppSecurityEnrollment session={session} />
        <details open className="hero-card" style={{marginBottom:16}}>
          <summary>Sua jornada Nexa · próximos passos e mensagens educativas</summary>
          <p style={{fontSize:13,opacity:0.85}}>Comece pela verificação de identidade, acompanhe suas etapas e escolha se deseja receber orientações por e-mail. A autorização é opcional.</p>
          <NexaLifecycleCoach accessToken={session?.accessToken} apiBaseUrl={API_URL}/>
        </details>
        {import.meta.env.VITE_NEXA_AGENTICS_PREVIEW_ENABLED === 'true' && (
          <details className="hero-card" style={{marginBottom: 16}} onToggle={(event) => setConsultantOpen(event.currentTarget.open)}>
            <summary>Maya · Sua assistente inteligente</summary>
            {consultantOpen && <NexaPremiumAgentics accessToken={session?.accessToken} apiBaseUrl={API_URL} />}
          </details>
        )}
        <MayaAgenticsPlanningBenefit accessToken={session?.accessToken} userId={user?.id || session?.user?.id || ''} apiBaseUrl={API_URL} />
        <section className="hero-card">
          <div>
            <StatusPill tone={isLegacy ? 'neutral' : 'success'}>
              {isLegacy ? 'Conta Beta preservada' : 'Carteira individual'}
            </StatusPill>
            <h1>Olá, {user?.fullName || session?.user?.fullName || user?.email}.</h1>
            <p>
              Sua conta Nexa está conectada. A infraestrutura financeira segue
              protegida pelas regras de auditoria e conciliação.
            </p>
          </div>
          <div className="wallet-summary">
            <span>Carteira</span>
            <strong>{shortenAddress(wallet.address || user?.walletAddress)}</strong>
            <small>{wallet.network || user?.walletNetwork || 'Polygon'}</small>
          </div>
        </section>

        <section className="metric-grid">
          <article className="metric-card">
            <span>Perfil</span>
            <strong>{isLegacy ? 'Beta / Legado' : 'Direct settlement'}</strong>
          </article>
          <article className="metric-card">
            <span>Vínculo da carteira</span>
            <strong>{user?.wallet?.privyLinked === true ? 'Privy vinculada' : 'Privy pendente'}</strong>
          </article>
          <article className="metric-card">
            <span>Auditoria</span>
            <strong>{directReady ? 'Concluída' : isLegacy ? 'Fluxo preservado' : 'Em homologação'}</strong>
          </article>
          <article className="metric-card">
            <span>Execução financeira</span>
            <strong>{executable ? 'Disponível' : 'Protegida'}</strong>
          </article>
        </section>

        {!executable && !isLegacy && (
          <div className="notice notice-info">
            Sua carteira já pode ser usada como identidade patrimonial. Entradas,
            saídas e liquidações reais continuam bloqueadas até a homologação
            contábil e operacional ser concluída.
          </div>
        )}

        <InvestCreditPreview accessToken={session.accessToken} apiUrl={API_URL} />

        <CryptoTaxReport accessToken={session.accessToken} apiUrl={API_URL} />

        <section className="content-grid">
          <article className="content-card">
            <h2>Minha carteira</h2>
            <p className="wallet-address">
              {wallet.address || user?.walletAddress || 'Carteira não encontrada'}
            </p>
            <p className="muted">
              Provider: {wallet.provider || user?.walletProvider || (isLegacy ? 'legado' : 'Privy')}
            </p>
          </article>

          <article className="content-card">
            <h2>Últimas movimentações</h2>
            {history.length ? (
              <div className="history-list">
                {history.slice(0, 6).map((item, index) => (
                  <div className="history-item" key={item.id || item.reference || index}>
                    <div>
                      <strong>{item.description || item.type || 'Movimentação'}</strong>
                      <small>
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString('pt-BR')
                          : 'Registro Nexa'}
                      </small>
                    </div>
                    <span>
                      {Number(item.amountUsdc ?? item.amount ?? 0).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 8,
                      })}{' '}
                      {item.asset || 'USDC'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Nenhuma movimentação carregada.</p>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}


function WalletActionPanel({action, session, user, profile, wallet, onDone, onCancel}) {
  const [prepared, setPrepared] = useState(null);
  const [hash, setHash] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const linkedAddress = String(
    profile?.wallet?.address || user?.walletAddress || '',
  ).toLowerCase();
  const activeAddress = String(wallet?.address || '').toLowerCase();
  const walletMatches = Boolean(
    linkedAddress && activeAddress && linkedAddress === activeAddress,
  );

  async function prepare() {
    setWorking(true);
    setError('');
    setPrepared(null);
    setConfirmation(null);
    setHash('');
    try {
      const response = await apiFetch(
        '/wallet-v15/transfer/onchain-direct/prepare',
        session.accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            receiverUsername: action.receiverUsername,
            amountUsdc: action.amountUsdc,
          }),
        },
      );
      if (response?.route !== 'ONCHAIN_DIRECT' || !response?.transactionRequest) {
        throw new Error('A transferência direta não está disponível para este destinatário.');
      }
      setPrepared(response);
    } catch (caught) {
      setError(caught?.message || 'Não foi possível preparar a transferência.');
    } finally {
      setWorking(false);
    }
  }

  async function confirm(hashValue) {
    return apiFetch(
      '/wallet-v15/transfer/onchain-direct/confirm',
      session.accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          receiverUsername:
            prepared?.receiver?.username || action.receiverUsername,
          amountUsdc: Number(prepared?.amountUsdc || action.amountUsdc),
          txHash: hashValue,
        }),
      },
    );
  }

  async function authorize() {
    if (!prepared?.transactionRequest || !walletMatches) return;
    setWorking(true);
    setError('');
    try {
      const txHash = await sendPreparedTransaction(
        wallet,
        prepared.transactionRequest,
      );
      setHash(txHash);
      const result = await confirm(txHash);
      setConfirmation(result);
      if (result?.completed === true) {
        clearWalletAction();
      }
    } catch (caught) {
      setError(caught?.message || 'Não foi possível autorizar a transferência.');
    } finally {
      setWorking(false);
    }
  }

  async function checkAgain() {
    if (!hash) return;
    setWorking(true);
    setError('');
    try {
      const result = await confirm(hash);
      setConfirmation(result);
      if (result?.completed === true) clearWalletAction();
    } catch (caught) {
      setError(caught?.message || 'Não foi possível atualizar a confirmação.');
    } finally {
      setWorking(false);
    }
  }

  const completed = confirmation?.completed === true;

  return (
    <main className="center-page">
      <section className="activation-card wallet-action-card">
        <BrandLockup portal />
        <span className="eyebrow">NEXA WALLET · BUILD 148</span>
        <h1>Autorizar envio na sua wallet</h1>
        <p>
          A Nexa preparou a transferência. A assinatura acontece aqui, na sua
          própria wallet Privy.
        </p>

        <div className="action-review">
          <div>
            <span>Destinatário</span>
            <strong>@{action.receiverUsername}</strong>
          </div>
          <div>
            <span>Valor</span>
            <strong>
              {Number(action.amountUsdc).toLocaleString('pt-BR', {
                maximumFractionDigits: 8,
              })}{' '}
              USDC
            </strong>
          </div>
          <div>
            <span>Rede</span>
            <strong>Polygon</strong>
          </div>
        </div>

        {!walletMatches ? (
          <div className="notice notice-danger">
            A wallet Privy desta sessão não corresponde à wallet vinculada à sua
            conta Nexa. Nenhuma assinatura será permitida.
          </div>
        ) : null}

        {!prepared && !completed ? (
          <button
            className="primary-button"
            onClick={prepare}
            disabled={working || !walletMatches}
          >
            {working ? 'Preparando…' : 'Revisar transferência'}
          </button>
        ) : null}

        {prepared && !hash ? (
          <>
            <div className="notice notice-info">
              Confira o @username e o valor. Operações confirmadas na blockchain
              podem ser irreversíveis.
            </div>
            <button
              className="primary-button"
              onClick={authorize}
              disabled={working || !walletMatches}
            >
              {working ? 'Aguardando autorização…' : 'Autorizar na wallet Privy'}
            </button>
          </>
        ) : null}

        {hash ? (
          <div className="tx-result">
            <span>Transação enviada</span>
            <code>{hash}</code>
            {completed ? (
              <strong className="success-copy">Transferência confirmada.</strong>
            ) : (
              <button
                className="secondary-button"
                onClick={checkAgain}
                disabled={working}
              >
                {working ? 'Atualizando…' : 'Atualizar confirmação'}
              </button>
            )}
          </div>
        ) : null}

        {error ? <p className="form-message error">{error}</p> : null}

        <div className="action-footer">
          <button className="text-button" onClick={onCancel}>
            Cancelar
          </button>
          {completed ? (
            <button className="secondary-button" onClick={onDone}>
              Voltar para a Nexa Wallet
            </button>
          ) : null}
        </div>

        <p className="security-note">
          A Nexa nunca recebe sua chave privada ou frase-semente.
        </p>
      </section>
    </main>
  );
}

function WalletActionIdentity({email, code, setCode, otpState, message, onConfirm, onResend, onCancel, onSwitchPrivy, emailMismatch}) {
  return (
    <main className="center-page">
      <section className="activation-card compact">
        <BrandLockup portal />
        <span className="eyebrow">AUTORIZAÇÃO PRIVY · BUILD 148</span>
        <h1>Confirme sua wallet para continuar</h1>
        <p>
          O envio sai da sua própria wallet. Confirme o mesmo e-mail da sua
          conta Nexa antes de assinar.
        </p>
        {emailMismatch ? (
          <>
            <div className="notice notice-danger">
              Há outra sessão Privy ativa neste navegador.
            </div>
            <button className="secondary-button" onClick={onSwitchPrivy}>
              Trocar sessão Privy
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>Código enviado para {email}</span>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
              />
            </label>
            <button
              className="primary-button"
              onClick={onConfirm}
              disabled={code.length < 4 || otpState === 'confirming'}
            >
              {otpState === 'confirming' ? 'Confirmando…' : 'Confirmar e continuar'}
            </button>
            <button
              className="text-button"
              onClick={onResend}
              disabled={otpState === 'sending'}
            >
              Reenviar código
            </button>
          </>
        )}
        <p className="form-message" aria-live="polite">{message}</p>
        <button className="text-button" onClick={onCancel}>Cancelar operação</button>
      </section>
    </main>
  );
}

export default function App() {
  const {
    ready: privyReady,
    authenticated,
    user: privyUser,
    getAccessToken,
    logout: privyLogout,
  } = usePrivy();
  const {wallets, ready: walletsReady} = useWallets();
  const {sendCode, loginWithCode} = useLoginWithEmail();
  const {createWallet} = useCreateWallet();

  const [session, setSession] = useState(() => {
    const accessToken = readAccessToken();
    return accessToken
      ? {accessToken, user: readStoredUser()}
      : null;
  });
  const [user, setUser] = useState(() => readStoredUser());
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(Boolean(readAccessToken()));
  const [message, setMessage] = useState('');
  const [otpState, setOtpState] = useState('idle');
  const [code, setCode] = useState('');
  const [walletAction, setWalletAction] = useState(() => readWalletAction());

  const creatingWalletRef = useRef(false);
  const linkingWalletRef = useRef(false);
  const auditedRef = useRef(false);

  const nexaEmail = normalizeEmail(user?.email || session?.user?.email);
  const privyEmail = getPrivyEmail(privyUser);
  const embeddedWallet = useMemo(() => getEmbeddedWallet(wallets), [wallets]);
  const isDirect = profile?.settlementProfile === 'direct_settlement';
  // Nexa creates/reuses the individual's Privy wallet automatically after
  // authenticated login, regardless of KYC stage. All financial operations
  // still require KYC approval, ownership proof and treasury readiness.
  // A generated nexa-managed address must never count as a Privy wallet.
  const needsWallet = Boolean(
    user?.id && user?.wallet?.privyLinked !== true
  );
  const emailMismatch = Boolean(
    authenticated && privyEmail && nexaEmail && privyEmail !== nexaEmail,
  );

  const loadContext = useCallback(async () => {
    const token = readAccessToken();
    if (!token) {
      setSession(null);
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [meData, profileData] = await Promise.all([
        apiFetch('/user/me', token),
        apiFetch('/direct-settlement/profile', token),
      ]);
      const nextUser = meData?.user || meData;
      const nextProfile = profileData?.profile || profileData;
      setSession({accessToken: token, user: nextUser});
      setUser(nextUser);
      setProfile(nextProfile);
      localStorage.setItem('nexa_user', JSON.stringify(nextUser));

      try {
        const historyData = await apiFetch('/transaction/history', token);
        const list =
          historyData?.transactions ||
          historyData?.history ||
          historyData?.data ||
          historyData;
        setHistory(Array.isArray(list) ? list : []);
      } catch {
        setHistory([]);
      }
    } catch (error) {
      if (error.status === 401) {
        clearNexaSession();
        setSession(null);
        setUser(null);
        setProfile(null);
      } else {
        setMessage(error.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.accessToken) loadContext();
  }, [session?.accessToken, loadContext]);

  const requestOtp = useCallback(
    async (force = false) => {
      if (!nexaEmail || !privyReady || authenticated) return;
      const markerKey = `nexa_privy_otp_sent:${nexaEmail}`;
      const lastSent = Number(sessionStorage.getItem(markerKey) || 0);
      if (!force && Date.now() - lastSent < 90_000) {
        setOtpState('sent');
        setMessage(`Use o código enviado para ${nexaEmail}.`);
        return;
      }

      setOtpState('sending');
      setMessage('Enviando o código de confirmação…');
      try {
        await sendCode({email: nexaEmail});
        sessionStorage.setItem(markerKey, String(Date.now()));
        setOtpState('sent');
        setMessage(`Código enviado para ${nexaEmail}.`);
      } catch (error) {
        setOtpState('error');
        setMessage(error.message || 'Não foi possível enviar o código.');
      }
    },
    [authenticated, nexaEmail, privyReady, sendCode],
  );

  useEffect(() => {
    if (
      (needsWallet || walletAction) &&
      privyReady &&
      !authenticated &&
      otpState === 'idle'
    ) {
      requestOtp(false);
    }
  }, [authenticated, needsWallet, otpState, privyReady, requestOtp, walletAction]);

  async function confirmOtp() {
    if (code.length < 4) return;
    setOtpState('confirming');
    setMessage('Confirmando sua identidade…');
    try {
      await loginWithCode({code});
      setOtpState('authenticated');
      setMessage('Identidade confirmada. Preparando sua carteira…');
    } catch (error) {
      setOtpState('sent');
      setMessage(error.message || 'Código inválido ou expirado.');
    }
  }

  async function switchPrivyAccount() {
    setMessage('Trocando para o e-mail da sua conta Nexa…');
    await privyLogout();
    setCode('');
    setOtpState('idle');
    sessionStorage.removeItem(`nexa_privy_otp_sent:${nexaEmail}`);
  }

  useEffect(() => {
    if (
      !needsWallet ||
      !authenticated ||
      !walletsReady ||
      embeddedWallet ||
      emailMismatch ||
      creatingWalletRef.current
    ) {
      return;
    }

    creatingWalletRef.current = true;
    setMessage('Criando sua carteira individual…');
    createWallet()
      .then(() => {
        setMessage('Carteira criada. Concluindo a proteção da conta…');
      })
      .catch((error) => {
        creatingWalletRef.current = false;
        setMessage(error.message || 'Não foi possível criar a carteira.');
      });
  }, [
    authenticated,
    createWallet,
    emailMismatch,
    embeddedWallet,
    needsWallet,
    walletsReady,
  ]);

  const linkWallet = useCallback(async () => {
    if (
      !needsWallet ||
      !session?.accessToken ||
      !authenticated ||
      !embeddedWallet?.address ||
      emailMismatch ||
      linkingWalletRef.current
    ) {
      return;
    }

    const privyWalletId = getWalletId(embeddedWallet);
    if (!privyWalletId) {
      setMessage('A carteira foi criada, mas o identificador ainda está sendo carregado.');
      return;
    }

    linkingWalletRef.current = true;
    setMessage('Finalizando a proteção da sua conta…');

    try {
      const privyAccessToken = await getAccessToken();
      if (!privyAccessToken) {
        throw new Error('A sessão Privy expirou. Confirme seu e-mail novamente.');
      }

      await apiFetch('/direct-settlement/wallet/link', session.accessToken, {
        method: 'POST',
        headers: {
          'x-privy-access-token': `Bearer ${privyAccessToken}`,
        },
        body: JSON.stringify({
          privyWalletId,
          walletAddress: embeddedWallet.address,
        }),
      });

      try {
        await apiFetch('/direct-settlement/wallet/audit', session.accessToken, {
          method: 'POST',
        });
      } catch {
        // O vínculo permanece válido; a auditoria pode ficar pendente enquanto
        // as flags financeiras e o modelo de custódia continuam bloqueados.
      }

      setMessage('Carteira vinculada. Sua conta está pronta.');
      await loadContext();
    } catch (error) {
      setMessage(error.message);
      linkingWalletRef.current = false;
    }
  }, [
    authenticated,
    emailMismatch,
    embeddedWallet,
    getAccessToken,
    loadContext,
    needsWallet,
    session?.accessToken,
  ]);

  useEffect(() => {
    linkWallet();
  }, [linkWallet]);

  useEffect(() => {
    if (
      !session?.accessToken ||
      !isDirect ||
      !profile?.wallet?.linked ||
      auditedRef.current
    ) {
      return;
    }

    auditedRef.current = true;
    apiFetch('/direct-settlement/wallet/audit', session.accessToken, {
      method: 'POST',
    })
      .then(() => loadContext())
      .catch(() => null);
  }, [isDirect, loadContext, profile?.wallet?.linked, session?.accessToken]);

  function cancelWalletAction() {
    clearWalletAction();
    setWalletAction(null);
    window.location.href = '/wallet-v148.html?tab=send';
  }

  function finishWalletAction() {
    clearWalletAction();
    setWalletAction(null);
    window.location.href = '/wallet-v148.html?tab=history';
  }

  async function logoutAll() {
    clearNexaSession();
    setSession(null);
    setUser(null);
    setProfile(null);
    setHistory([]);
    setCode('');
    setOtpState('idle');
    creatingWalletRef.current = false;
    linkingWalletRef.current = false;
    auditedRef.current = false;
    if (authenticated) await privyLogout();
  }

  if (!session?.accessToken) {
    return (
      <NexaAuth
        onAuthenticated={(nextSession) => {
          setSession(nextSession);
          setUser(nextSession.user);
          setLoading(true);
        }}
      />
    );
  }

  if (loading || !profile) {
    return (
      <main className="center-page">
        <section className="activation-card compact">
          <div className="progress-ring">N</div>
          <h1>Preparando sua Nexa…</h1>
          <p>{message || 'Carregando sua conta com segurança.'}</p>
        </section>
      </main>
    );
  }

  if (walletAction && (!authenticated || emailMismatch)) {
    return (
      <WalletActionIdentity
        email={nexaEmail}
        code={code}
        setCode={setCode}
        otpState={otpState}
        message={message}
        onConfirm={confirmOtp}
        onResend={() => requestOtp(true)}
        onCancel={cancelWalletAction}
        onSwitchPrivy={switchPrivyAccount}
        emailMismatch={emailMismatch}
      />
    );
  }

  if (needsWallet) {
    return (
      <WalletActivation
        email={nexaEmail}
        code={code}
        setCode={setCode}
        otpState={otpState}
        message={message}
        onConfirm={confirmOtp}
        onResend={() => requestOtp(true)}
        onSwitchPrivy={switchPrivyAccount}
        emailMismatch={emailMismatch}
      />
    );
  }

  if (walletAction) {
    return (
      <WalletActionPanel
        action={walletAction}
        session={session}
        user={user}
        profile={profile}
        wallet={embeddedWallet}
        onDone={finishWalletAction}
        onCancel={cancelWalletAction}
      />
    );
  }

  return (
    <Dashboard
      session={session}
      user={user}
      profile={profile}
      history={history}
      onRefresh={loadContext}
      onLogout={logoutAll}
    />
  );
}
