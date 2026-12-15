import { buildWordStarter } from "./export-word";
import type { ProtocolTemplate } from "./protocol-template";

/**
 * A template's Word export to start from: the app's Word document, laid out with its placeholders
 * (`buildWordStarter`), to download, adapt in Word and put back.
 */
export function buildTemplateWordStarter(template: ProtocolTemplate, t: (key: string) => string, locale: string): Promise<ArrayBuffer> {
  return buildWordStarter(template, t, locale);
}
