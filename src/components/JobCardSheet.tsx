import React from 'react';
import { JobCard } from '../types/jobCard';
import { formatDateString } from '../lib/utils';
import logoImg from '../assets/logo.png';

export interface JobCardSheetProps {
  card: JobCard;
  copyLabel: string;
  id: string;
  className?: string;
}

export const JobCardSheet: React.FC<JobCardSheetProps> = ({
  card,
  copyLabel,
  id,
  className = '',
}) => {
  const isHybrid = card.mode === 'HYBRID_HARD_COPY' || !card.mode;

  // In the "Hybrid Hard-Copy Path", the printed PDF and physical sheet must have:
  // - Date Attended and Time Attended blank
  // - Representative Signature line blank (remove printed text)
  // - Customer Signature line blank (remove printed text)
  // - Customer Confirmation Date blank (remove system inserted date)
  // - Date Completed & Time Completed blank
  // - Customer Name & Designation blank so they fill and sign physically
  const displayAttendedDate = isHybrid ? '' : (card.attendedDate ? formatDateString(card.attendedDate) : '');
  const displayAttendedTime = isHybrid ? '' : (card.attendedTime || '');
  const displayCompletedDate = isHybrid ? '' : (card.completedDate ? formatDateString(card.completedDate) : '');
  const displayCompletedTime = isHybrid ? '' : (card.completedTime || '');
  const displayRepSignature = isHybrid
    ? ''
    : (card.assignedEngineers && card.assignedEngineers.length > 0 ? card.assignedEngineers[0].name : '');
  const displayAuthorisedPerson = isHybrid
    ? ''
    : (card.customerConfirmation?.personName || card.contactPerson || '');
  const displayDesignation = isHybrid
    ? ''
    : (card.customerConfirmation?.designation || '');
  const displaySignature = isHybrid
    ? ''
    : (card.customerConfirmation?.personName || '');
  const displayConfirmationDate = isHybrid
    ? ''
    : (card.customerConfirmation?.confirmedAt
        ? formatDateString(card.customerConfirmation.confirmedAt.split('T')[0])
        : (card.completedDate ? formatDateString(card.completedDate) : ''));
  const displayRemarks = isHybrid
    ? ''
    : (card.customerConfirmation?.remarks || '');

  return (
    <div 
      id={id}
      className={`bg-white text-slate-900 shadow-xl border border-slate-800 p-4 sm:p-5 mx-auto font-sans print:shadow-none print:m-0 w-full max-w-[748px] min-h-[1077px] flex flex-col justify-between box-border ${className}`}
      style={{ fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif" }}
    >
      <div className="space-y-3.5 flex-1 flex flex-col justify-between">
        {/* HEADER ROW: LOGO, TITLE & JOB CARD NUMBER */}
        <div className="flex items-start justify-between relative pb-2 border-b border-slate-300">
          {/* Top Left: Swifttech Logo */}
          <div className="flex items-center">
            <img 
              src={logoImg} 
              alt="SWIFTTECH inc" 
              className="h-12 w-auto max-w-[180px] object-contain"
              crossOrigin="anonymous"
            />
          </div>

          {/* Top Center: Main Company & Document Heading */}
          <div className="text-center absolute left-0 right-0 top-0 pointer-events-none">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 uppercase">
              JOB CARD – FIELD SERVICES
            </h1>
            <p className="text-[11.5px] text-slate-800 font-normal mt-0.5">
              No.27, Somathalagala Mawatha, Gangodawila,Nugegoda
            </p>
            <p className="text-[11.5px] text-slate-800 font-normal">
              Tel: 0112866836
            </p>
          </div>

          {/* Top Right: Job Card Number & Copy Indicator */}
          <div className="text-right flex-shrink-0">
            <div className="text-sm font-semibold tracking-wide text-slate-800 font-mono">
              {card.jobCardNumber}
            </div>
            <div className="text-xs text-slate-500 font-normal mt-0.5">
              {copyLabel}
            </div>
          </div>
        </div>

        {/* TOP CLIENT & ASSIGNMENT DETAILS WITH UNDERLINED FIELDS */}
        <div className="pt-1.5 space-y-2 text-[13px] text-slate-900">
          {/* Engineer Assigned */}
          <div className="flex items-baseline gap-2">
            <span className="w-36 font-normal flex-shrink-0">Engineer assigned :</span>
            <div className="flex-1 border-b border-slate-700 pb-0.5 font-medium px-1 text-slate-900 min-h-[22px]">
              {card.assignedEngineers && card.assignedEngineers.length > 0
                ? card.assignedEngineers.map((e) => e.name).join(', ')
                : ''}
            </div>
          </div>

          {/* Customer Name */}
          <div className="flex items-baseline gap-2">
            <span className="w-36 font-normal flex-shrink-0">Customer Name&nbsp;&nbsp;&nbsp;&nbsp;:</span>
            <div className="flex-1 border-b border-slate-700 pb-0.5 font-medium px-1 text-slate-900 min-h-[22px]">
              {card.customerName || ''}
            </div>
          </div>

          {/* Customer Address */}
          <div className="flex items-baseline gap-2">
            <span className="w-36 font-normal flex-shrink-0">Customer Address&nbsp;:</span>
            <div className="flex-1 border-b border-slate-700 pb-0.5 font-medium px-1 text-slate-900 min-h-[22px]">
              {card.customerAddress || ''}
            </div>
          </div>
        </div>

        {/* NATURE OF THE COMPLAIN */}
        <div className="pt-1">
          <div className="flex items-baseline justify-between text-[13px] mb-1">
            <span className="font-bold text-slate-900">Nature of the Complain</span>
            <div className="flex items-baseline gap-6 text-[12.5px]">
              <span className="text-slate-800">
                Complain Date: <span className="font-medium underline underline-offset-4 decoration-slate-400">{formatDateString(card.loggedDate)}</span>
              </span>
              <span className="text-slate-800">
                Time: <span className="font-medium underline underline-offset-4 decoration-slate-400">{card.loggedTime || '—'}</span>
              </span>
            </div>
          </div>

          {/* 3 Ruled Horizontal Lines for Complaint Details */}
          <div className="space-y-0 text-[13px]">
            <div className="border-b border-slate-400 py-0.5 min-h-[25px] px-1 text-slate-900 font-medium flex items-center">
              {card.complaintNature || ''}
            </div>
            <div className="border-b border-slate-400 py-0.5 min-h-[25px]"></div>
            <div className="border-b border-slate-400 py-0.5 min-h-[25px]"></div>
          </div>
        </div>

        {/* WORK DONE SECTION */}
        <div className="pt-1">
          <div className="text-[13px] font-bold text-slate-900 mb-1">
            Work Done
          </div>

          {/* Ruled Horizontal Lines for Work Done */}
          <div className="space-y-0 text-[13px]">
            {Array.from({ length: 12 }).map((_, idx) => {
              const step = card.workDoneSteps?.[idx];
              let lineText = '';
              if (step) {
                lineText = `${idx + 1}. ${step.description}${step.completedAt ? ` (${step.completedAt})` : ''}`;
              } else if (idx === 0 && (!card.workDoneSteps || card.workDoneSteps.length === 0)) {
                lineText = card.statusSummary || '';
              }

              return (
                <div 
                  key={idx} 
                  className="border-b border-slate-400 py-0.5 min-h-[24px] px-1 text-slate-900 font-normal flex items-center"
                >
                  {lineText}
                </div>
              );
            })}
          </div>
        </div>

        {/* DATES & TIMES ATTENDED / COMPLETED */}
        <div className="pt-1 grid grid-cols-2 gap-8 text-[13px]">
          {/* Left Column: Dates */}
          <div className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="w-28 font-normal flex-shrink-0">Date Attended</span>
              <div className="flex-1 border-b border-slate-700 pb-0.5 px-1 font-medium text-slate-900 min-h-[20px]">
                {displayAttendedDate}
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="w-28 font-normal flex-shrink-0">Date completed</span>
              <div className="flex-1 border-b border-slate-700 pb-0.5 px-1 font-medium text-slate-900 min-h-[20px]">
                {displayCompletedDate}
              </div>
            </div>
          </div>

          {/* Right Column: Times */}
          <div className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="w-28 font-normal flex-shrink-0">Time Attended</span>
              <div className="flex-1 border-b border-slate-700 pb-0.5 px-1 font-medium text-slate-900 min-h-[20px]">
                {displayAttendedTime}
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="w-28 font-normal flex-shrink-0">Time Completed</span>
              <div className="flex-1 border-b border-slate-700 pb-0.5 px-1 font-medium text-slate-900 min-h-[20px]">
                {displayCompletedTime}
              </div>
            </div>
          </div>
        </div>

        {/* SIGNATURE OF REPRESENTATIVE */}
        <div className="pt-1.5 text-[13px]">
          <div className="flex items-baseline gap-2">
            <span className="font-normal flex-shrink-0">Signature of Representative:</span>
            <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 font-serif italic text-slate-800 min-h-[22px]">
              {displayRepSignature}
            </div>
          </div>
        </div>

        {/* CUSTOMER CONFIRMATION SECTION */}
        <div className="pt-1.5 space-y-1.5 text-[13px] border-t border-slate-300">
          <div className="font-bold underline text-slate-900 uppercase tracking-wide">
            CUSTOMER CONFIRMATION
          </div>
          <p className="text-slate-800 text-[12px] font-normal leading-tight">
            Confirm that the above services are deliverd to me & work carried out is satisfactory.
          </p>

          <div className="space-y-1.5 pt-0.5">
            {/* Name of Authorised Person */}
            <div className="flex items-baseline gap-2">
              <span className="font-normal flex-shrink-0">Name of the Authorised Person:</span>
              <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 font-medium text-slate-900 min-h-[20px]">
                {displayAuthorisedPerson}
              </div>
            </div>

            {/* Designation */}
            <div className="flex items-baseline gap-2">
              <span className="font-normal flex-shrink-0">Designation:</span>
              <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 text-slate-800 min-h-[20px]">
                {displayDesignation}
              </div>
            </div>

            {/* Signature and Date */}
            <div className="grid grid-cols-2 gap-6">
              <div className="flex items-baseline gap-2">
                <span className="font-normal flex-shrink-0">Signature:</span>
                <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 font-serif italic text-slate-800 min-h-[20px]">
                  {displaySignature}
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-normal flex-shrink-0">Date:</span>
                <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 text-slate-800 min-h-[20px]">
                  {displayConfirmationDate}
                </div>
              </div>
            </div>

            {/* Remarks */}
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-normal flex-shrink-0">Remarks:</span>
                <div className="flex-1 border-b border-dotted border-slate-700 pb-0.5 px-2 text-slate-800 italic min-h-[20px]">
                  {displayRemarks}
                </div>
              </div>
              {/* 2 additional dotted lines for multi-line remarks space */}
              <div className="border-b border-dotted border-slate-700 min-h-[18px]"></div>
              <div className="border-b border-dotted border-slate-700 min-h-[18px]"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
