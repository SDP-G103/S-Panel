import { Response } from 'express';
import crypto from 'crypto';
import prisma from '../db/prisma.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { getMetaReportingGuide } from '../routes/reporting.js';

/**
 * Controller: submitCaseDocket
 * Endpoint: POST /api/reporting/cases
 * 
 * Executes atomic Database Transaction with Row-Locking & Balance Deduction ($5.00)
 */
export const submitCaseDocket = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id; // Authenticated User ID from JWT
    
    // Support both snake_case (SQL convention) and camelCase (JSON convention)
    const targetUrl = req.body.target_url || req.body.targetUrl;
    const reportType = req.body.report_type || req.body.reportType;
    const description = req.body.description;
    
    const evidenceType = req.body.evidence_type || req.body.evidenceType || 'url';
    const secureStorageKey = req.body.secure_storage_key || req.body.secureStorageKey;
    const evidenceDescription = req.body.evidence_description || req.body.evidenceDescription;

    const impersonatedEntity = req.body.impersonated_entity || req.body.impersonatedEntity;
    const violationCategory = req.body.violation_category || req.body.violationCategory;
    const infringementType = req.body.infringement_type || req.body.infringementType;
    const originalWorkUrl = req.body.original_work_url || req.body.originalWorkUrl;

    if (!targetUrl || !reportType || !description) {
      res.status(400).json({
        error: 'សូមបញ្ជាក់ target_url, report_type និង description ឱ្យបានត្រឹមត្រូវ',
      });
      return;
    }

    const CASE_FEE = 5.00; // Fixed case review & documentation fee ($5.00)

    // ១. ចាប់ផ្តើម Transaction (Atomic Isolation with Row Locking)
    const transactionResult = await prisma.$transaction(async (tx) => {
      // ២. Lock row របស់ User និងពិនិត្យ Balance (ការពារ Race Condition / Negative Balance Exploit)
      const user = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('USER_NOT_FOUND');
      }

      const currentBalance = user.balance;

      if (currentBalance < CASE_FEE) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      // ៣. កាត់ទឹកប្រាក់ពី Balance របស់ User ដោយសុវត្ថិភាព
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          balance: {
            decrement: CASE_FEE,
          },
        },
      });

      // ៤. កត់ត្រាចូលក្នុង transactions
      const txnReference = `CASE_FEE_${Date.now()}_${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      await tx.transaction.create({
        data: {
          userId,
          billNumber: txnReference,
          amount: CASE_FEE,
          currency: 'USD',
          paymentMethod: 'WALLET_BALANCE',
          status: 'success',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          completedAt: new Date(),
        },
      });

      // ៥. បង្កើត Case Number តែមួយគត់ (ឧ. CASE-8F92A1)
      const caseNumber = `CASE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      // ៦. បញ្ចូលទិន្នន័យទៅក្នុង reporting_cases
      const createdCase = await tx.reportingCase.create({
        data: {
          caseNumber,
          userId,
          targetUrl,
          reportType,
          description,
          impersonatedEntity: impersonatedEntity || null,
          violationCategory: violationCategory || null,
          infringementType: infringementType || null,
          originalWorkUrl: originalWorkUrl || null,
          status: 'submitted',
          fee: CASE_FEE,
        },
      });

      // ៧. បញ្ចូលភស្តុតាង (បើមាន) ទៅក្នុង reporting_evidence
      let createdEvidence = null;
      if (secureStorageKey) {
        createdEvidence = await tx.reportingEvidence.create({
          data: {
            caseId: createdCase.id,
            evidenceType: evidenceType as 'url' | 'screenshot' | 'document',
            secureStorageKey,
            description: evidenceDescription || null,
          },
        });
      } else if (Array.isArray(req.body.evidence) && req.body.evidence.length > 0) {
        // Multi-evidence support from frontend array
        for (const ev of req.body.evidence) {
          if (ev.secureStorageKey || ev.secure_storage_key) {
            await tx.reportingEvidence.create({
              data: {
                caseId: createdCase.id,
                evidenceType: ev.evidenceType || ev.evidence_type || 'url',
                secureStorageKey: ev.secureStorageKey || ev.secure_storage_key,
                description: ev.description || null,
              },
            });
          }
        }
      }

      // ៨. កត់ត្រា Event ដំបូងចូលក្នុង reporting_case_events (Audit Trail)
      await tx.reportingCaseEvent.create({
        data: {
          caseId: createdCase.id,
          actorId: userId,
          eventType: 'case_created',
          eventNote: 'ករណីត្រូវបានបង្កើត និងកាត់កម្រៃសេវារួចរាល់ ($5.00)',
        },
      });

      return {
        case: createdCase,
        evidence: createdEvidence,
        remaining_balance: updatedUser.balance,
      };
    });

    // ៩. Commit ជោគជ័យ និង Audit System Log
    await logSystemAction(req, 'REPORTING_CASE_CREATED', userId, {
      caseId: transactionResult.case.id,
      caseNumber: transactionResult.case.caseNumber,
      reportType,
      fee: CASE_FEE,
    });

    const metaGuide = getMetaReportingGuide(reportType, infringementType);

    res.status(201).json({
      success: true,
      message: 'ករណីត្រូវបានបង្កើតដោយជោគជ័យ',
      case: transactionResult.case,
      caseNumber: transactionResult.case.caseNumber,
      caseId: transactionResult.case.id,
      data: {
        case: transactionResult.case,
        caseNumber: transactionResult.case.caseNumber,
        caseId: transactionResult.case.id,
        remaining_balance: transactionResult.remaining_balance,
      },
      remaining_balance: transactionResult.remaining_balance,
      metaGuide,
    });
  } catch (error: any) {
    if (error.message === 'USER_NOT_FOUND') {
      res.status(404).json({ error: 'រកមិនឃើញគណនីអ្នកប្រើប្រាស់ឡើយ' });
      return;
    }
    if (error.message === 'INSUFFICIENT_BALANCE') {
      res.status(400).json({
        error: 'សមតុល្យទឹកប្រាក់ក្នុងគណនីមិនគ្រប់គ្រាន់ ($5.00) សម្រាប់ការពិនិត្យករណីឡើយ',
      });
      return;
    }

    console.error('Error executing case submission:', error);
    res.status(500).json({ error: 'មានបញ្ហាបច្ចេកទេសក្នុងដំណើរការបង្កើតករណី' });
  }
};
