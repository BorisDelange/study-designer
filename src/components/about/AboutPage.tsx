import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { getStudyDesignerLabels } from "@/lib/i18n";
import { GITHUB_MIRROR_URL, SOURCE_URL } from "@/lib/version";

/** The About page (the header's About): why the tool, its author, Linkr, its licence and code. */
export default function AboutPage({ locale }: { locale: string }) {
  const l = getStudyDesignerLabels(locale);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <PageHeader title={l["sd.nav.about"]} className="mb-8" />
      <div className="mx-auto w-full max-w-3xl [&>section:first-child]:mt-0">{locale === "en" ? <AboutEn /> : <AboutFr />}</div>
    </div>
  );
}

const P = "mt-2 text-sm text-muted-foreground leading-relaxed text-justify";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Strong({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-foreground">{children}</strong>;
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="font-medium text-foreground underline-offset-4 hover:underline" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const BUTTON =
  "inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground no-underline";

const FRAMAGIT_ICON = "M503.5 204.6L502.8 202.8L433.1 21C431.7 17.5 429.2 14.4 425.9 12.4C422.8 10.4 419.3 9.4 415.8 9.5C412.2 9.6 408.7 10.7 405.8 12.8C402.9 14.9 400.7 17.9 399.5 21.3L346.8 174.6H165.2L112.5 21.3C111.3 17.9 109.1 14.9 106.2 12.8C103.3 10.7 99.8 9.6 96.2 9.5C92.6 9.4 89.1 10.5 86.1 12.4C82.8 14.4 80.3 17.5 78.9 21L9.3 202.8L8.5 204.6C-1.5 230.8-2.7 259.6 5 286.3C12.6 313 29.1 336.3 51.7 352.6L186.2 452.3L253.8 504.6C257.5 507.3 261.9 508.7 266.4 508.7C270.9 508.7 275.3 507.3 279 504.6L346.6 452.3L481.1 352.6C503.7 336.3 520.2 313 527.8 286.3C535.5 259.6 534.3 230.8 524.3 204.6L503.5 204.6Z";
const GITHUB_ICON = "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.4 3-.405 1.02.005 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";

function SourceCodeButtons() {
  return (
    <div className="mt-5 flex flex-wrap justify-center gap-3">
      <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className={BUTTON}>
        <svg viewBox="0 0 512 512" fill="currentColor" className="h-4 w-4 shrink-0 text-orange-500">
          <path d={FRAMAGIT_ICON} />
        </svg>
        <span>Framagit</span>
      </a>
      <a href={GITHUB_MIRROR_URL} target="_blank" rel="noopener noreferrer" className={BUTTON}>
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0 text-foreground">
          <path d={GITHUB_ICON} />
        </svg>
        <span>GitHub</span>
      </a>
    </div>
  );
}

function AboutFr() {
  return (
    <>
      <Section title={"Pourquoi cet outil ?"}>
        <p className={P}>
          La rédaction de protocoles de recherche sur entrepôts de données de santé (EDS) reste largement <Strong>non standardisée</Strong>
          {" "}: protocoles en texte libre, variables documentées dans des tableurs, codes médicaux choisis sans gouvernance partagée. Cette
          hétérogénéité limite la <Strong>reproductibilité</Strong>, freine la <Strong>multicentricité</Strong> et complique le{" "}
          <Strong>partage de code</Strong> entre équipes.
        </p>
        <p className={P}>
          Study Designer propose une interface graphique pour concevoir des protocoles{" "}
          <Strong>formalisés, lisibles par machine, alignés sur OMOP{"‑"}CDM</Strong> — afin de renforcer l'accès aux EDS et la
          standardisation de la recherche secondaire.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Pour aller plus loin sur les EDS et la conception d'études{" "}:{" "}
          <Out href="https://linkr.interhop.org/resources/#theme/basics">Comprendre les entrepôts de données de santé</Out>.
        </p>
      </Section>
      <Section title="Auteur">
        <p className={P}>
          Study Designer a été créé par <Out href="https://linkr.interhop.org/people/boris-delange/">Boris Delange</Out>, Assistant Hospitalo
          {"‑"}Universitaire en informatique médicale au CHU de Rennes et à l'Université de Rennes.
        </p>
      </Section>
      <Section title="Interopérabilité avec Linkr">
        <p className={P}>
          Study Designer est interopérable avec <Out href="https://linkr.interhop.org">Linkr</Out>
          {" "}: une étude conçue ici peut être <Strong>exportée puis ré{"‑"}importée dans Linkr</Strong> pour passer à la phase
          d'analyse sur les données. Pour en savoir plus, consultez la <Out href="https://linkr.interhop.org/docs/">documentation Linkr</Out>.
        </p>
      </Section>
      <Section title="Open source">
        <p className={P}>
          Le code source est publié sous licence <Out href="https://cecill.info/licences/Licence_CeCILL_V2.1-fr.txt">CeCILL v2.1</Out>. Les
          contributions, retours et signalements de bugs sont les bienvenus.
        </p>
        <SourceCodeButtons />
      </Section>
    </>
  );
}

function AboutEn() {
  return (
    <>
      <Section title="Why this tool?">
        <p className={P}>
          Designing research protocols on health data warehouses remains largely <Strong>non{"‑"}standardized</Strong>: protocols written in
          prose, variables tracked in spreadsheets, medical codes selected without shared governance. This heterogeneity limits{" "}
          <Strong>reproducibility</Strong>, hinders <Strong>multicentric studies</Strong>, and makes <Strong>code sharing</Strong> across teams
          harder.
        </p>
        <p className={P}>
          Study Designer offers a graphical interface to author{" "}
          <Strong>formalized, machine{"‑"}readable protocols aligned with OMOP{"‑"}CDM</Strong> — to strengthen access to clinical data
          warehouses and standardize secondary research.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          To dig deeper into clinical data warehouses and study design (in French):{" "}
          <Out href="https://linkr.interhop.org/en/resources/#theme/basics">Understanding health data warehouses</Out>.
        </p>
      </Section>
      <Section title="Author">
        <p className={P}>
          Study Designer was created by <Out href="https://linkr.interhop.org/en/people/boris-delange/">Boris Delange</Out>, Hospital
          {"‑"}University Assistant Physician in medical informatics at Rennes University Hospital and the University of Rennes.
        </p>
      </Section>
      <Section title="Interoperability with Linkr">
        <p className={P}>
          Study Designer is interoperable with <Out href="https://linkr.interhop.org">Linkr</Out>: a study designed here can be{" "}
          <Strong>exported and re{"‑"}imported into Linkr</Strong> to move on to data analysis. For more details, see the{" "}
          <Out href="https://linkr.interhop.org/en/docs/">Linkr documentation</Out>.
        </p>
      </Section>
      <Section title="Open source">
        <p className={P}>
          The source code is published under the <Out href="https://cecill.info/licences/Licence_CeCILL_V2.1-en.txt">CeCILL v2.1</Out> license.
          Contributions, feedback and bug reports are welcome.
        </p>
        <SourceCodeButtons />
      </Section>
    </>
  );
}
