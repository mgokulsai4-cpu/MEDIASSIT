import { createWorker } from 'tesseract.js';
import { Doctor } from '../models/Doctor.js';
import { MedicalReport } from '../models/MedicalReport.js';
import { Patient } from '../models/Patient.js';
import { ScannedReport } from '../models/ScannedReport.js';
import { Errors } from '../utils/ApiError.js';
import { nextId } from '../utils/idGen.js';
import { logger } from '../utils/logger.js';
import {
  analyzeReportText,
  buildScanSummaryText,
  consolidateReports,
  type DigestSourceReport,
  type DigestSourceScan,
} from './reportSummarizer.js';

type OcrWorker = Awaited<ReturnType<typeof createWorker>>;
let workerPromise: Promise<OcrWorker> | null = null;

async function getWorker() {
  if (!workerPromise) {
    logger.info('Initializing tesseract OCR worker (first scan downloads language data)');
    workerPromise = createWorker('eng', undefined, {
      // Without this handler tesseract throws an uncaught exception on unreadable
      // images, which would take down the whole API process.
      errorHandler: (err: unknown) => logger.warn('Tesseract worker error: ' + String(err)),
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

async function resetWorker(worker: OcrWorker) {
  workerPromise = null;
  try {
    await worker.terminate();
  } catch {
    // Worker already gone; nothing else to clean up.
  }
}

function decodeImage(imageBase64: string): Buffer {
  const base64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) throw Errors.badRequest('Image data is empty');
  if (buffer.length > 10 * 1024 * 1024) throw Errors.badRequest('Image too large (max 10MB)');
  return buffer;
}

export async function scanReportImage(patientId: string, imageBase64: string) {
  const buffer = decodeImage(imageBase64);
  const worker = await getWorker();
  let text = '';
  try {
    const { data } = await worker.recognize(buffer);
    text = (data.text ?? '').trim();
  } catch (err) {
    logger.warn('OCR recognition failed: ' + (err as Error).message);
    await resetWorker(worker);
    throw Errors.badRequest('Could not read the image. Upload a clear photo of a printed report.');
  }
  if (text.length === 0) {
    throw Errors.badRequest('No readable text found in the image. Try a clearer photo.');
  }

  const insight = analyzeReportText(text);

  const scan = await ScannedReport.create({
    scan_id: await nextId('SC'),
    patient_id: patientId,
    title: insight.title,
    report_type: insight.report_type,
    report_date: insight.report_date,
    raw_text: text,
    ai_summary: buildScanSummaryText(insight),
    summary_json: insight,
    summary_points: insight.points,
  });
  logger.audit('report-scan', {
    scan_id: scan.scan_id,
    patient_id: patientId,
    chars: text.length,
    abnormal: insight.abnormal_values.length,
  });
  return scan;
}

export async function listScannedReports(patientId: string) {
  return ScannedReport.find({ patient_id: patientId }).sort({ created_at: -1 }).lean();
}

export async function getScannedReport(scanId: string) {
  const scan = await ScannedReport.findOne({ scan_id: scanId }).lean();
  if (!scan) throw Errors.notFound('Scanned report not found');
  return scan;
}

/**
 * Build one consolidated, point-wise digest from every scanned paper report
 * and every doctor-created report for a patient. Doctors read this instead of
 * opening each report one by one.
 */
export async function getPatientReportDigest(patientId: string) {
  const [patient, scans, reports] = await Promise.all([
    Patient.findOne({ patient_id: patientId }).lean(),
    ScannedReport.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(50).lean(),
    MedicalReport.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(50).lean(),
  ]);
  if (!patient) throw Errors.notFound('Patient not found');

  const doctorIds = [...new Set(reports.map((report) => report.doctor_id))];
  const doctors = doctorIds.length
    ? await Doctor.find({ doctor_id: { $in: doctorIds } }).select('doctor_id name').lean()
    : [];
  const doctorMap = new Map(doctors.map((doctor) => [doctor.doctor_id, doctor.name]));

  return consolidateReports({
    patient,
    scans: scans as unknown as DigestSourceScan[],
    reports: reports.map((report) => ({
      ...report,
      doctor_name: doctorMap.get(report.doctor_id) ?? '',
    })) as unknown as DigestSourceReport[],
  });
}
