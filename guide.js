/* PJ RGHS One - portal guide in Hinglish (from the older PJ RGHS Desk and PJ Hub, both by the same owner).
   Rules carry their date; the official links let the person check them. */
(function (root) {
  'use strict';
  const U = 'https://rghs.rajasthan.gov.in/', D = U + 'RGHS/downloadHomeDocument?filename=/appdata26/RghsHome/2026/';
  root.PJGuide = {
    PORTAL: U + 'RGHS/',
    groups: [
      ['Roz ke kaam', [
        ['hospitalDashboard', 'Hospital Dashboard', 'Notice aur package code.'],
        ['tmsBis', 'Naya TID banana', 'OPD, IPD ya Day Care ka TID. Live photo zaroori.'],
        ['tmsOPDDetails', 'OPD details aur claim', 'Hospital software ke bill se form bharne wala PJ panel yahin khulta hai.'],
        ['tmsBisTrack', 'Transaction ID Tracker', 'Har TID ka status. Ise kholte hi reject aur upload wale TID One mein aa jate hain.'],
        ['tmsBisTrack1', 'Tracker (Excel download)', 'Claim month aur doctor ke saath Excel.']]],
      ['Query, reject aur paise', [
        ['hosQueryPanel', 'Claim Query Panel', 'TPA / CU / audit ki query. Auto reply panel yahin chalta hai.'],
        ['tmsRejectedReopenHospital', 'Reject TID ki appeal', 'Auto appeal panel yahin chalta hai.'],
        ['tmsShortPayment', 'Kam paise ki appeal', 'Sirf IPD / Day Care. Auto appeal panel yahin chalta hai.'],
        ['tmsShortPaymentStatus', 'Kam paise ki appeal ka status', 'Bheji hui appeal kahan tak pahunchi.'],
        ['transactionidstatusforhopital', 'Ek TID ki poori history', 'Kis din kya hua, sab yahan.'],
        ['tmsPaymentTrack', 'Payment Tracker', 'UTR, TDS, final amount. Kholte hi One mein save.'],
        ['hospitalreplyqcpada', 'RGHS ke notice', 'Notice aur aapke jawab.']]],
      ['IPD / Day Care', [
        ['tmsPreAuthForm', 'Pre-auth: IPD / Day Care', 'Package ki approval.'],
        ['patientAdmission', 'Admission', 'Approval ke baad.'],
        ['tmsPackageAddOn', 'Package jodna / badalna', 'Discharge se pehle.'],
        ['extendedStayRequest', 'Zyada din rukna', 'Package ke second-last din request daalein.'],
        ['patientDischargeClaimSubmission', 'Discharge form', 'Usi din, live photo ke saath.'],
        ['patientClaimSubmission', 'Claim submission', 'Iske bina claim TPA tak nahi jaata.'],
        ['tmsEmergencyConversion', 'Emergency TID badalna', '72 ghante mein normal mein badlein.'],
        ['tidConversionRequest', 'ICU / Ward badalna', 'Medical management case.'],
        ['tmsFeedBack', 'Patient feedback form', 'Discharge ke baad.'],
        ['deletewronglydischargedtid', 'Galat discharge hatana', '']]],
      ['OPD ke khaas kaam aur baaki', [
        ['tmsPreAuthFormOpd', 'Pre-auth: OPD', 'Jab test Rs. 2,000 se zyada hon.'],
        ['opdPhotographExemption', 'Live photo se chhoot', 'Bed-ridden patient.'],
        ['tidDeletion', 'Galat TID hatana', ''], ['deletedtidDetails', 'Hataye gaye TID', ''],
        ['lowerTDSForm', 'Kam TDS certificate', ''], ['abhaFetchRecordsConsentTms', 'ABHA records', ''], ['getHfrData', 'HFR details', '']]]
    ],
    checks: [
      ['opd', 'OPD', 'OPD details TID ke 72 ghante mein save karein.', ['Live photo li (ya relaxation letter)', 'Doctor ka RMC number sahi', 'Consultation: 1 (Rs. 135) ya 1A (Rs. 350, sirf PG doctor)', 'Parchi par doctor ka khud ka sign aur seal (1 Sept 2026 order)', 'Complaints, history aur vitals saaf likhe hain', 'Test Rs. 2,000 se upar hon to pre-approval (13 July 2026 se)', 'Bill aur claim ka amount barabar']],
      ['ipd', 'IPD', 'Discharge entry usi din, claim 72 ghante mein.', ['Discharge summary', 'Final bill, beneficiary ke sign ke saath', 'Detailed bill aur saari reports', 'Treatment notes (ICP)', 'OT note (surgery mein)', 'Implant invoice aur sticker', 'Feedback form', 'Discharge live photo', 'Claim Submission Form']],
      ['dc', 'Day Care', 'Claim discharge ke 72 ghante mein.', ['TID aur live photo', 'Pre-auth approval', 'Procedure / OT note', 'Discharge summary', 'Final bill aur detailed bill', 'Reports', 'Feedback form', 'Claim Submission Form']],
      ['pre', 'Pre-auth', 'TID ke 72 ghante mein bhejein.', ['Doctor ki prescription, diagnosis saaf', 'Report jo diagnosis dikhaye', 'Patient ka signed consent', 'Sahi package code', 'Card balance package se zyada', 'Koi doosra admission khula nahi']]
    ],
    rejects: [
      ['Query ka jawab time par nahi gaya', 'Query Panel roz kholein. One date paas aane par notification deta hai.'],
      ['Claim late submit hua', 'Discharge wale din hi file banayein. Late ho jaye to kaaran likh kar appeal karein.'],
      ['Document nahi mila ya dhundhla', '150 se 200 DPI par scan karein. Upload se pehle checklist dekhein.'],
      ['Bill aur claim ka amount alag', 'Hospital software ka bill aur claim ek saath milayein. One ye check khud karta hai.'],
      ['Ek hi test ya consultation do baar', 'Bill theek karein, phir hi jawab bhejein.'],
      ['Test Rs. 2,000 se upar, approval nahi', 'Pehle OPD pre-auth. Ek parchi ke test alag visit mein na baantein.'],
      ['Parchi par doctor ka khud ka sign nahi', '1 Sept 2026 se junior ya staff ka sign nahi chalta.'],
      ['Galat package ya code', 'Package Code Master se code aur rate milayein.'],
      ['Bina zaroorat admission ya test', 'Har test aur admission ka clinical reason parchi / notes mein likhwayein.'],
      ['Discharge photo ya eye-blink nahi', 'Critical patient ho to khaas medical reason likh kar lagayein (order 8 Oct 2026).']
    ],
    links: [
      ['Circular aur notice', U + 'RGHS/home/circularNotice', 'Naye order yahin aate hain'],
      ['SOP: IPD, Day Care, OPD', D + '2026-06-03/SOPs_for_IPD_DAY_CARE_and_OPD_under_RGHS.pdf', '03-06-2026'],
      ['Query reply TAT circular', D + '2026-04-13/TatCircular13042026.pdf', '13-04-2026'],
      ['Reject claim reopen', U + 'RGHS_Rejected_Reopen_Functionality.pdf', '01-12-2023'],
      ['Hospital Guidelines', U + 'HospitalGuidelines_28_11_2024.pdf', '28-11-2024'],
      ['OPD test Rs. 2,000 circular', D + '2026-07-10/OPDMoreThan2000Circular.pdf', '10-07-2026'],
      ['Doctor verification circular', D + '2026-09-01/CircularMandatorVerification.pdf', '01-09-2026'],
      ['Package Code Master', U + 'RGHS_PACKAGE_CODE_MASTER_07_01_2025.pdf', '07-01-2025'],
      ['TMS user guide', U + 'tmsguideline.pdf', 'Portal ke menu'],
      ['SSO login', 'https://sso.rajasthan.gov.in/signin', 'Portal ka darwaza']
    ]
  };
})(typeof self !== 'undefined' ? self : globalThis);
