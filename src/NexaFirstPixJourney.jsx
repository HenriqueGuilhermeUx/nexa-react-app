import {useState} from 'react';

const CLIENT_STAGES = new Set(['deposit_screen_opened','pix_method_selected']);
const NEXT_STEP_LINK = {
  link_privy_wallet: '/ativar-carteira.html',
  verify_wallet_ownership: '/ativar-carteira.html',
  finish_wallet_activation: '/ativar-carteira.html',
};

/**
 * Authenticated, non-financial instrumentation. No amounts, PII, QR codes,
 * payment IDs, or transaction data are collected. Best-effort only.
 */
async function reportJourneyStage({stage,accessToken,apiBaseUrl}) {
  if (!CLIENT_STAGES.has(stage) || !accessToken) return;
  try {
    await fetch(apiBaseUrl+'/deposit-journey/event',{
      method:'POST',headers:{
        Authorization:'Bearer '+accessToken,'Content-Type':'application/json',
      },
      body:JSON.stringify({stage,eventId:crypto.randomUUID()}),
      keepalive:false,
    });
  } catch { /* Never block account navigation or a financial operation. */ }
}

export default function NexaFirstPixJourney({accessToken,apiBaseUrl,kycStatus}) {
  const [open,setOpen]=useState(false);
  const [method,setMethod]=useState('');
  const [checking,setChecking]=useState(false);
  const [readiness,setReadiness]=useState(null);
  const [checkError,setCheckError]=useState('');

  if(String(kycStatus||'').toLowerCase()!=='approved' || !accessToken) return null;

  const showGuide=()=>{
    setOpen(true);
    if(!open) void reportJourneyStage({stage:'deposit_screen_opened',accessToken,apiBaseUrl});
  };

  const checkReadiness=async()=>{
    setChecking(true);
    setReadiness(null);
    setCheckError('');
    try {
      // Read-only backend guard, evaluated for the authenticated account.
      // This endpoint NEVER creates a charge or transfers assets.
      const response=await fetch(apiBaseUrl+'/fiat-deposit/wallet-first/entry-readiness',{
        headers:{Authorization:'Bearer '+accessToken,Accept:'application/json'},
        cache:'no-store',
      });
      if(!response.ok) throw new Error('Não foi possível verificar a disponibilidade agora.');
      const result=await response.json();
      if(result?.success!==true || typeof result?.ready!=='boolean') {
        throw new Error('Não foi possível verificar a disponibilidade agora.');
      }
      setReadiness({
        ready:result.ready===true,
        nextStep:String(result.nextStep||''),
        message:String(result.message||''),
        deliveryMayTakeLonger:result.deliveryMayTakeLonger===true,
      });
    } catch {
      // Fail closed: never advertise Pix as available on timeout or API error.
      setCheckError('A disponibilidade do Pix não pôde ser confirmada. Nenhuma cobrança foi criada. Tente novamente mais tarde.');
    } finally {
      setChecking(false);
    }
  };

  const choosePix=()=>{
    setMethod('pix');
    if(method!=='pix') void reportJourneyStage({stage:'pix_method_selected',accessToken,apiBaseUrl});
    void checkReadiness();
  };

  const supportLink=readiness && NEXT_STEP_LINK[readiness.nextStep] || '';

  return (
    <section className="hero-card" aria-label="Primeiro depósito na Nexa">
      <StatusLabel />
      <h2>Seu primeiro depósito, sem complicação</h2>
      <p>Com sua identidade aprovada, você pode conhecer como colocar saldo na Nexa. O primeiro depósito é opcional.</p>
      {!open ? (
        <button type="button" className="secondary-button" onClick={showGuide}>
          Entender como depositar
        </button>
      ) : (
        <div>
          <p>Antes de continuar, escolha um método para conhecer as etapas.</p>
          <button type="button" className="secondary-button" onClick={choosePix}
            disabled={checking} aria-pressed={method==='pix'}>Pix — adicionar reais</button>
          {method==='pix' && (
            <div className="notice notice-info" aria-live="polite">
              <p>Para depositar via Pix, abra a função de depósitos disponível na sua conta Nexa, confira o valor, o destinatário, as taxas, a cotação de USDC e os prazos antes de autorizar no seu banco.</p>
              <p>O portal não gera uma cobrança Pix diretamente nesta seção. Não foi criado QR Code, não houve débito e nenhuma compra foi realizada.</p>
              {checking && <p role="status">Verificando se o Pix está liberado para a sua conta…</p>}
              {checkError && <p role="alert">{checkError}</p>}
              {readiness && !checking && (
                readiness.ready ? (
                  <>
                    <p><strong>Pix disponível para continuar.</strong> {readiness.message}</p>
                    {readiness.deliveryMayTakeLonger && <p><strong>Atenção:</strong> o envio do USDC pode levar mais tempo após o pagamento. Acompanhe o status na Wallet.</p>}
                    <p>A próxima tela exigirá que você revise as condições e escolha se deseja gerar o Pix. A transferência do seu banco só ocorre com sua autorização.</p>
                    <a className="secondary-button" href="/wallet-v148.html?tab=deposit">Abrir Pix na Wallet</a>
                  </>
                ) : (
                  <>
                    <p><strong>Próxima etapa:</strong> {readiness.message || 'O Pix ainda não está habilitado para sua conta.'}</p>
                    {supportLink && <p><a href={supportLink}>Continuar ativação da carteira</a></p>}
                    <p>Não envie Pix para endereços antigos nem tente transferir recursos por fora do aplicativo.</p>
                  </>
                )
              )}
              {!checking && <p><button type="button" className="text-button" onClick={()=>void checkReadiness()}>Verificar disponibilidade novamente</button></p>}
              <p>Se a opção não aparecer, consulte os canais oficiais de suporte da Nexa. Não envie senhas nem comprovantes por mensagens abertas.</p>
            </div>
          )}
          <button type="button" className="text-button" onClick={()=>{setOpen(false);setMethod('');setReadiness(null);setCheckError('');}}>
            Fechar orientação
          </button>
        </div>
      )}
    </section>
  );
}

function StatusLabel() {
  return <span className="status-pill">IDENTIDADE VERIFICADA</span>;
}
