import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type { StudentReportRecord } from "./report-repository.js";

export type ReportFormat = "csv" | "xlsx" | "pdf";

export interface ReportExporter {
  readonly format: ReportFormat;
  readonly contentType: string;
  readonly fileExtension: string;
  export(records: readonly StudentReportRecord[]): Promise<Buffer>;
}

const columns: Array<{
  key: keyof StudentReportRecord;
  header: string;
}> = [
  { key: "fullName", header: "Nombre completo" },
  { key: "documentId", header: "Documento" },
  { key: "email", header: "Correo" },
  { key: "phone", header: "Teléfono" },
  { key: "neighborhood", header: "Barrio" },
  { key: "cityOfOrigin", header: "Ciudad de origen" },
  { key: "gender", header: "Género" },
  { key: "programName", header: "Programa" },
  { key: "groupName", header: "Grupo" },
  { key: "enrollmentStatus", header: "Estado matrícula" },
  { key: "enrolledAt", header: "Fecha de matrícula" }
];

export class CsvExporter implements ReportExporter {
  readonly format = "csv" as const;
  readonly contentType = "text/csv; charset=utf-8";
  readonly fileExtension = "csv";

  async export(records: readonly StudentReportRecord[]): Promise<Buffer> {
    const header = columns.map(({ header }) => escapeCsv(header)).join(",");
    const rows = records.map((record) =>
      columns.map(({ key }) => escapeCsv(csvSafeValue(String(record[key])))).join(",")
    );
    return Buffer.from(`\uFEFF${[header, ...rows].join("\r\n")}\r\n`, "utf8");
  }
}

export class ExcelExporter implements ReportExporter {
  readonly format = "xlsx" as const;
  readonly contentType =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  readonly fileExtension = "xlsx";

  async export(records: readonly StudentReportRecord[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Centro Cultural Lucy Tejada";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Estudiantes", {
      views: [{ state: "frozen", ySplit: 1 }]
    });
    sheet.columns = columns.map(({ header, key }) => ({
      header,
      key,
      width: Math.max(16, Math.min(34, header.length + 4))
    }));
    sheet.autoFilter = { from: "A1", to: "K1" };
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF2B2D6E" }
    };
    records.forEach((record) => sheet.addRow(record));
    const output = await workbook.xlsx.writeBuffer();
    return Buffer.isBuffer(output) ? output : Buffer.from(output);
  }
}

export class PdfExporter implements ReportExporter {
  readonly format = "pdf" as const;
  readonly contentType = "application/pdf";
  readonly fileExtension = "pdf";

  async export(records: readonly StudentReportRecord[]): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({
        size: "A4",
        layout: "landscape",
        margin: 36,
        bufferPages: false,
        compress: false,
        info: { Title: "Listado de estudiantes - Centro Cultural Lucy Tejada" }
      });
      const chunks: Buffer[] = [];
      document.on("data", (chunk: Buffer) => chunks.push(chunk));
      document.once("error", reject);
      document.once("end", () => resolve(Buffer.concat(chunks)));

      document.fontSize(16).fillColor("#2b2d6e").text("Listado de estudiantes", {
        continued: true
      });
      document.fontSize(9).fillColor("#555555").text(
        `   Centro Cultural Lucy Tejada · Generado ${new Date().toLocaleDateString("es-CO")}`
      );
      document.moveDown();

      for (const record of records) {
        const values = columns.map(({ key, header }) => `${header}: ${String(record[key])}`);
        const line = values.join("  |  ");
        document
          .fontSize(7.5)
          .fillColor("#1f2233")
          .text(line, { width: 770, lineGap: 1 });
        document.moveDown(0.35);
      }

      if (records.length === 0) {
        document.fontSize(10).fillColor("#555555").text("No hay registros para los filtros seleccionados.");
      }
      document.end();
    });
  }
}

function csvSafeValue(value: string): string {
  const firstCharacter = value.trimStart().charAt(0);
  return ["=", "+", "-", "@"].includes(firstCharacter) ? `'${value}` : value;
}

function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
