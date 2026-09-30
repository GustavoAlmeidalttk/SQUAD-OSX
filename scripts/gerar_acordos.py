# -*- coding: utf-8 -*-
"""Gera os documentos (.docx e .pdf) dos acordos de interconexão exibidos
pelo Assistente do ITXView ISP Edition (CitationCard -> pdfUrl/docUrl).

Roda de: itxview-isp-prototype/scripts/gerar_acordos.py
Saída em: itxview-isp-prototype/public/docs/acordos/doc-0XX.{docx,pdf}

IMPORTANTE — duplicação deliberada: o conteúdo de cada acordo (titulo,
partner, sla, texto) também existe em src/data/mockCorpus.js, usado pelo
Assistente para busca/citação no chat. Os dois NÃO são lidos um do outro —
se editar aqui, edite também o texto correspondente em mockCorpus.js (e
vice-versa) para o resumo do chat continuar batendo com o documento aberto.

Requer LibreOffice instalado (soffice) para a etapa de conversão a PDF;
sem ele, o script ainda gera os .docx normalmente, só pula o PDF.
"""
import os
import subprocess
import sys

from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(SCRIPT_DIR, "..", "public", "docs", "acordos")

SOFFICE_CANDIDATOS = [
    r"C:\Program Files\LibreOffice\program\soffice.exe",
    r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    "soffice",
]

ACORDOS = [
    dict(id="doc-001", titulo="Acordo de Interconexão de Voz — PPI-01 · Boreal",
         partner="PPI-01 · Boreal", inicio="2023-04-01", status="vigente",
         sla={"Ocupação Erlang máxima": "85%", "Disponibilidade mínima": "99,5%"},
         texto="Acordo bilateral de interconexão de voz entre a rede do ISP e a rede da Boreal via PPI-01, nos termos do Regulamento Geral de Interconexão. Estabelece capacidade contratada em Erlang por rota de DDD, com obrigação de expansão de capacidade quando a ocupação ultrapassar 85% da capacidade planejada por período superior a 2h consecutivas. Disponibilidade mínima contratada de 99,5% mensal. Roteamento alternativo entre PPIs é permitido em caso de sobrecarga, desde que reportado à outra parte em até 24h."),
    dict(id="doc-002", titulo="Acordo de Interconexão de Voz — PPI-02 · Meridiana",
         partner="PPI-02 · Meridiana", inicio="2022-11-15", status="vigente",
         sla={"Ocupação Erlang máxima": "85%", "Disponibilidade mínima": "99,5%"},
         texto="Acordo de interconexão de voz via PPI-02 com a Meridiana, com condições equivalentes às demais operadoras integradas: capacidade contratada por rota de DDD, limite operacional de 85% de ocupação Erlang, disponibilidade mínima de 99,5%. Cláusula de simetria de tráfego de entrada e saída conforme Regulamento Geral de Interconexão vigente."),
    dict(id="doc-003", titulo="Acordo de Interconexão de Voz — PPI-03 · Austral",
         partner="PPI-03 · Austral", inicio="2021-06-01", status="vigente",
         sla={"Ocupação Erlang máxima": "80%", "Disponibilidade mínima": "99,0%"},
         texto="Acordo de interconexão de voz via PPI-03 com a Austral, com limite operacional de 80% de ocupação Erlang (mais conservador que os demais acordos vigentes) e disponibilidade mínima de 99,0%. Inclui cláusula de qualidade de enriquecimento de CDR (mismatch de código nacional/CN) com prazo de correção de 48h após notificação formal."),
    dict(id="doc-004", titulo="Acordo de Interconexão de Voz — PPI-04 · Zênite",
         partner="PPI-04 · Zênite", inicio="2024-01-10", status="vigente",
         sla={"Ocupação Erlang máxima": "90%", "Disponibilidade mínima": "99,5%"},
         texto="Acordo de interconexão de voz via PPI-04 com a Zênite. Limite operacional de 90% de ocupação Erlang antes de caracterizar sobrecarga contratual — o mais permissivo entre os quatro PPIs vigentes. Disponibilidade mínima de 99,5%. Cláusula de contingência prevê rota alternativa obrigatória para DDDs com rota única quando a ocupação ultrapassar o limite por mais de 3h consecutivas."),
    dict(id="doc-005", titulo="Acordo de Trânsito IP — Upstream Boreal Fibra",
         partner="Upstream Boreal Fibra", inicio="2023-02-01", status="vigente",
         sla={"Disponibilidade mínima": "99,9%", "Latência máxima": "25ms", "Capacidade contratada": "10 Gbps"},
         texto="Contrato de trânsito IP full-route com a Boreal Fibra, capacidade contratada de 10 Gbps, disponibilidade mínima de 99,9% e latência máxima de 25ms para destinos nacionais. Cláusula de saturação: acima de 85% de utilização média em janela de 1h, o ISP deve notificar a Boreal Fibra com 30 dias de antecedência para negociar upgrade de capacidade; acima de 95%, a operadora não garante SLA de latência."),
    dict(id="doc-006", titulo="Acordo de Trânsito IP — Upstream Planalto",
         partner="Upstream Planalto", inicio="2022-08-15", status="vigente",
         sla={"Disponibilidade mínima": "99,5%", "Latência máxima": "30ms", "Capacidade contratada": "5 Gbps"},
         texto="Contrato de trânsito IP com a Planalto, capacidade contratada de 5 Gbps, disponibilidade mínima de 99,5%. Cláusula de estabilidade de sessão BGP: mais de 2 flaps de sessão em janela de 24h caracteriza não conformidade e dá direito a crédito proporcional na fatura do mês. Cláusula de congestionamento de porta IX prevê expansão obrigatória em até 15 dias úteis após notificação de saturação sustentada."),
    dict(id="doc-007", titulo="Acordo de Peering — AS65000 × Peer Hiperescala Alfa",
         partner="Peer Hiperescala Alfa", inicio="2020-05-01", status="vigente",
         sla={"Disponibilidade mínima": "99,9%", "Latência-alvo": "15ms"},
         texto="Acordo de peering settlement-free bilateral entre AS65000 e a rede da Hiperescala Alfa, sem custo de tráfego entre as partes, sujeito a critério de proporcionalidade de tráfego (ratio máximo 3:1 entre as direções). Latência-alvo de 15ms para tráfego de cache/CDN. Não cobre tráfego de trânsito de terceiros — apenas tráfego originado ou destinado às redes diretamente conectadas ao acordo."),
    dict(id="doc-008", titulo="Acordo de Peering — AS65000 × Peer CDN Beta",
         partner="Peer CDN Beta", inicio="2021-09-20", status="vigente",
         sla={"Disponibilidade mínima": "99,9%", "Latência-alvo": "10ms"},
         texto="Acordo de peering settlement-free com a CDN Beta, com cláusula de segurança de roteamento: ambas as partes se comprometem a manter RPKI (Resource Public Key Infrastructure) válido para os prefixos anunciados via esta sessão. Anúncio de prefixo com RPKI inválido ou mudança abrupta de AS-path sem aviso prévio caracteriza violação do acordo e autoriza suspensão temporária da sessão pela parte afetada até resolução."),
    dict(id="doc-009", titulo="Acordo de Peering — AS65000 × Peer Streaming Gama",
         partner="Peer Streaming Gama", inicio="2022-03-01", status="vigente",
         sla={"Disponibilidade mínima": "99,9%", "Latência-alvo": "10ms"},
         texto="Acordo de peering com cache local (appliance de CDN) da Streaming Gama hospedado na rede do ISP. Sem custo de tráfego entre as partes; o ISP arca com energia e rack do appliance de cache. Cláusula de dimensionamento: a Streaming Gama pode solicitar upgrade do appliance quando o tráfego médio ultrapassar 80% da capacidade da interface por 7 dias consecutivos."),
    dict(id="doc-010", titulo="Acordo de Peering — AS65000 × Peer ISP Regional A",
         partner="Peer ISP Regional A", inicio="2025-06-01", status="vigente",
         sla={"Disponibilidade mínima": "99,0%", "Latência-alvo": "20ms"},
         texto="Acordo de peering settlement-free regional, viabilizando troca direta de tráfego para prefixos concentrados na região Sudeste sem passar por trânsito pago. Latência-alvo de 20ms. Cláusula de reciprocidade: ambas as partes podem anunciar rotas mais específicas para prefixos próprios sem necessidade de novo acordo, desde que dentro do escopo geográfico já definido em anexo técnico."),
]


def gerar_docx(acordo):
    doc = Document()
    styles = doc.styles["Normal"]
    styles.font.name = "Calibri"
    styles.font.size = Pt(10.5)

    doc.add_heading(acordo["titulo"], level=1)

    meta = doc.add_paragraph()
    meta.add_run(f"Parte: {acordo['partner']}\n")
    meta.add_run(f"Vigência: {acordo['status']} · desde {acordo['inicio']}\n")
    meta.paragraph_format.space_after = Pt(6)

    doc.add_heading("Condições de SLA", level=2)
    table = doc.add_table(rows=1, cols=2)
    table.style = "Light Grid Accent 1"
    hdr = table.rows[0].cells
    hdr[0].text = "Parâmetro"
    hdr[1].text = "Valor contratado"
    for k, v in acordo["sla"].items():
        row = table.add_row().cells
        row[0].text = k
        row[1].text = v

    doc.add_heading("Objeto e cláusulas", level=2)
    p = doc.add_paragraph(acordo["texto"])
    p.paragraph_format.space_after = Pt(10)

    nota = doc.add_paragraph()
    run = nota.add_run(
        "Documento sintético gerado para fins de demonstração — ITXView ISP Edition (Vísent OSX "
        "Telecomunicações S/A). Não representa um contrato real."
    )
    run.italic = True
    run.font.size = Pt(8.5)
    nota.alignment = WD_ALIGN_PARAGRAPH.LEFT

    out_path = os.path.join(OUT_DIR, f"{acordo['id']}.docx")
    doc.save(out_path)
    return out_path


def encontrar_soffice():
    for candidato in SOFFICE_CANDIDATOS:
        if os.path.isabs(candidato) and os.path.isfile(candidato):
            return candidato
        if not os.path.isabs(candidato):
            from shutil import which
            achado = which(candidato)
            if achado:
                return achado
    return None


def gerar_pdf(soffice, docx_path):
    subprocess.run(
        [soffice, "--headless", "--convert-to", "pdf", "--outdir", OUT_DIR, docx_path],
        check=True, capture_output=True,
    )


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    soffice = encontrar_soffice()
    if not soffice:
        print("[aviso] LibreOffice (soffice) não encontrado — gerando só .docx, sem PDF.")

    for a in ACORDOS:
        path = gerar_docx(a)
        print("gerado:", path)
        if soffice:
            gerar_pdf(soffice, path)
            print("gerado:", path.replace(".docx", ".pdf"))

    sys.exit(0)
