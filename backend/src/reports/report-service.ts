import type { ReportExporter, ReportFormat } from "./report-exporters.js";
import { ReportError } from "./report-errors.js";
import type {
  ReportCatalog,
  ReportFilters,
  ReportPage,
  ReportRepository,
  StudentReportRecord
} from "./report-repository.js";

export interface ExportedReport {
  buffer: Buffer;
  contentType: string;
  fileName: string;
}

export class ReportService {
  private readonly exportersByFormat: ReadonlyMap<ReportFormat, ReportExporter>;

  constructor(
    private readonly repository: ReportRepository,
    exporters: readonly ReportExporter[],
    private readonly maximumExportRows = 10_000
  ) {
    const exporterMap = new Map<ReportFormat, ReportExporter>();
    for (const exporter of exporters) {
      if (exporterMap.has(exporter.format)) {
        throw new Error(`Existe más de un exportador para el formato ${exporter.format}.`);
      }
      exporterMap.set(exporter.format, exporter);
    }
    this.exportersByFormat = exporterMap;
    if (!Number.isSafeInteger(maximumExportRows) || maximumExportRows < 1) {
      throw new RangeError("El límite de exportación debe ser un entero positivo.");
    }
  }

  getCatalog(programId?: string): ReportCatalog {
    return this.repository.findCatalog(programId);
  }

  preview(filters: ReportFilters, page: number): ReportPage {
    try {
      return this.repository.findFiltered(filters, page, 20);
    } catch (error) {
      if (error instanceof RangeError) {
        throw new ReportError(error.message, 400);
      }
      throw error;
    }
  }

  async export(filters: ReportFilters, format: string): Promise<ExportedReport> {
    if (format !== "csv" && format !== "xlsx" && format !== "pdf") {
      throw new ReportError("El formato debe ser CSV, XLSX o PDF.", 400);
    }
    const exporter = this.exportersByFormat.get(format);
    if (exporter === undefined) {
      throw new ReportError(`No hay un exportador configurado para ${format}.`, 400);
    }
    const records: StudentReportRecord[] = this.repository.findAllFiltered(
      filters,
      this.maximumExportRows
    );
    const buffer = await exporter.export(records);
    return {
      buffer,
      contentType: exporter.contentType,
      fileName: `lucy-tejada-estudiantes-${new Date().toISOString().slice(0, 10)}.${exporter.fileExtension}`
    };
  }
}
