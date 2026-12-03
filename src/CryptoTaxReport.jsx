import {useCallback, useEffect, useState} from 'react';

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const qty = (value) => Number(value || 0).toLocaleString('pt-BR', {maximumFractionDigits: 8});
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (key) => `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(0, 4)}`;
const dateLabel = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : '');

/**
 * Relatório de IR de criptoativos: apuração mensal (isenção de R$ 35 mil), DARF,
 * Bens e Direitos em 31/12 e pendências. Dados vêm de /tax-report/crypto.
 */
export default function CryptoTaxReport({accessToken, apiUrl}) {
  const currentYear = new Date().getFullYear();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(currentYear);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${apiUrl}/tax-report/crypto?year=${year}`, {
        headers: {Authorization: `Bearer ${accessToken}`},
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || 'Não foi possível gerar o relatório agora.');
      setReport(body);
    } catch (err) {
      setReport(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [accessToken, apiUrl, year]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function downloadCsv() {
    try {
      const response = await fetch(`${apiUrl}/tax-report/crypto/csv?year=${year}`, {
        headers: {Authorization: `Bearer ${accessToken}`},
      });
      if (!response.ok) throw new Error('Falha ao baixar o arquivo.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nexa-ir-cripto-${year}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  }

  const years = [];
  for (let y = currentYear; y >= currentYear - 4; y -= 1) years.push(y);
  const taxableMonths = report?.months?.filter((m) => m.taxBrl > 0) || [];

  return (
    <details className="hero-card" style={{marginBottom: 16}} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Imposto de Renda · seus criptoativos</summary>
      <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '12px 0'}}>
        <label htmlFor="tax-year" className="muted">Ano</label>
        <select id="tax-year" value={year} onChange={(event) => setYear(Number(event.target.value))}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <button className="secondary-button" onClick={() => void load()} disabled={loading}>{loading ? 'Calculando…' : 'Atualizar'}</button>
        {report && <button className="secondary-button" onClick={() => void downloadCsv()}>Baixar planilha (CSV)</button>}
      </div>

      {error && <div className="notice notice-info">{error}</div>}

      {report && (
        <>
          <section className="metric-grid">
            <article className="metric-card"><span>Total vendido no ano</span><strong>{brl(report.totals.alienationsBrl)}</strong></article>
            <article className="metric-card"><span>Ganho isento</span><strong>{brl(report.totals.exemptGainBrl)}</strong></article>
            <article className="metric-card"><span>Ganho tributável</span><strong>{brl(report.totals.taxableGainBrl)}</strong></article>
            <article className="metric-card"><span>Imposto estimado</span><strong>{brl(report.totals.taxBrl)}</strong></article>
          </section>

          {taxableMonths.length > 0 && (
            <div className="notice notice-info" style={{marginTop: 12}}>
              {taxableMonths.map((m) => (
                <div key={m.month}>
                  <strong>{monthLabel(m.month)}:</strong> você vendeu {brl(m.alienationsBrl)} (acima de R$ 35 mil). DARF de {brl(m.taxBrl)}, código {m.darfCode}, até {dateLabel(m.darfDueDate)}.
                </div>
              ))}
            </div>
          )}

          <article className="content-card" style={{marginTop: 12}}>
            <h2>Mês a mês</h2>
            {report.months.length === 0 ? (
              <p className="muted">Nenhuma venda ou troca de cripto registrada em {report.year}. Sem ganho de capital a apurar.</p>
            ) : (
              <table style={{width: '100%', fontSize: 13, borderCollapse: 'collapse'}}>
                <thead><tr><th align="left">Mês</th><th align="right">Vendido</th><th align="right">Ganho</th><th align="left">Situação</th></tr></thead>
                <tbody>
                  {report.months.map((m) => (
                    <tr key={m.month}>
                      <td>{monthLabel(m.month)}</td>
                      <td align="right">{brl(m.alienationsBrl)}</td>
                      <td align="right">{brl(m.gainsBrl + m.lossesBrl)}</td>
                      <td>{m.exempt ? 'Isento (até R$ 35 mil)' : `Tributável · ${brl(m.taxBrl)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>

          <article className="content-card" style={{marginTop: 12}}>
            <h2>Bens e Direitos em 31/12/{report.year}</h2>
            {report.closingHoldings.length === 0 ? (
              <p className="muted">Sem saldo registrado na Nexa ao fim do ano.</p>
            ) : report.closingHoldings.map((h) => (
              <div key={h.asset} style={{borderTop: '1px solid rgba(127,127,127,.2)', padding: '10px 0'}}>
                <strong>Grupo {h.irpfGroup} · Código {h.irpfCode}</strong> <span className="muted">({h.irpfCodeLabel})</span>
                <div>{qty(h.quantity)} {h.asset} · custo {brl(h.costBrl)} {h.mustDeclare ? '· declaração obrigatória' : '· abaixo de R$ 5 mil (opcional)'}</div>
                <div className="muted" style={{fontSize: 12, display: 'flex', gap: 8, alignItems: 'flex-start'}}>
                  <span style={{flex: 1}}>Discriminação: {h.discriminacao}</span>
                  <button className="text-button" onClick={() => navigator.clipboard?.writeText(h.discriminacao)}>Copiar</button>
                </div>
              </div>
            ))}
            {report.openingHoldings.length > 0 && (
              <p className="muted" style={{fontSize: 12}}>
                Situação em 31/12/{report.year - 1}: {report.openingHoldings.map((h) => `${qty(h.quantity)} ${h.asset} (${brl(h.costBrl)})`).join(' · ')}
              </p>
            )}
          </article>

          {report.pending.length > 0 && (
            <article className="content-card" style={{marginTop: 12}}>
              <h2>Para revisar ({report.pending.length})</h2>
              <ul style={{fontSize: 13, paddingLeft: 18}}>
                {report.pending.slice(0, 20).map((p, i) => <li key={`${p.operationId}-${i}`}>{dateLabel(p.at.slice(0, 10))} · {p.reason}</li>)}
              </ul>
            </article>
          )}

          <ul className="muted" style={{fontSize: 12, paddingLeft: 18, marginTop: 12}}>
            {report.notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </>
      )}
    </details>
  );
}
