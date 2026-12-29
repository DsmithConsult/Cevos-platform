export const MOTOR_SUPPLIER_INTELLIGENCE = [
  {
    id: "cascadia-motion",
    supplier: {
      name: "Cascadia Motion",
      entityType: "manufacturer",
      website: "https://cascadiamotion.com",
      verificationStatus: "Verified",
    },
    rfqOutreach: {
      status: "Sent",
      statusSummary: "Sent ? technical response pending",
      notes: "RFQ sent for 400V-class commercial traction motor and inverter package; awaiting authoritative datasheet package and formal pricing.",
    },
    candidateProducts: [
      {
        id: "cascadia-candidate-400v-traction",
        label: "400V-Class Traction Motor & Inverter Candidate (Model Pending RFQ)",
        architecture: "Discrete or integrated motor + inverter",
        provenance: "unknown",
        verificationStatus: "Unreviewed",
        datasheetUrl: null,
        specs: {
          peakPowerKw: null,
          continuousPowerKw: null,
          peakTorqueNm: null,
          maxRpm: null,
          nominalVoltageV: null,
          weightLb: null,
          cooling: null,
        },
        commercial: {
          quotedAmount: null,
          currency: "USD",
        },
        notes: "Unverified candidate placeholder; exact Cascadia Motion model designation and ratings remain null pending RFQ response.",
      },
    ],
  },
  {
    id: "dana-tm4",
    supplier: {
      name: "Dana TM4",
      entityType: "manufacturer",
      website: "https://danatm4.com",
      verificationStatus: "Verified",
    },
    rfqOutreach: {
      status: "Sent",
      statusSummary: "Sent ? technical response pending",
      notes: "RFQ sent for commercial fleet electric traction drive system; awaiting official torque/speed curves, CAD envelope, and quote.",
    },
    candidateProducts: [
      {
        id: "dana-tm4-candidate-commercial-drive",
        label: "Commercial Fleet Electric Traction Drive Candidate (Model Pending RFQ)",
        architecture: "Direct drive or commercial reduction drive",
        provenance: "unknown",
        verificationStatus: "Unreviewed",
        datasheetUrl: null,
        specs: {
          peakPowerKw: null,
          continuousPowerKw: null,
          peakTorqueNm: null,
          maxRpm: null,
          nominalVoltageV: null,
          weightLb: null,
          cooling: null,
        },
        commercial: {
          quotedAmount: null,
          currency: "USD",
        },
        notes: "Unverified candidate placeholder; exact Dana TM4 system designation and ratings remain null pending RFQ response.",
      },
    ],
  },
  {
    id: "inovance-automotive",
    supplier: {
      name: "Inovance Automotive",
      entityType: "manufacturer",
      website: "https://inovance.eu",
      verificationStatus: "Verified",
    },
    rfqOutreach: {
      status: "Sent",
      statusSummary: "Sent ? technical response pending",
      notes: "RFQ sent for 400V traction motor / integrated e-drive solution; awaiting authoritative datasheet, cooling spec, and MOQ quote.",
    },
    candidateProducts: [
      {
        id: "inovance-candidate-400v-edrive",
        label: "400V Traction Motor / Integrated e-Drive Candidate (Model Pending RFQ)",
        architecture: "3-in-1 integrated e-Drive or discrete motor + inverter",
        provenance: "unknown",
        verificationStatus: "Unreviewed",
        datasheetUrl: null,
        specs: {
          peakPowerKw: null,
          continuousPowerKw: null,
          peakTorqueNm: null,
          maxRpm: null,
          nominalVoltageV: null,
          weightLb: null,
          cooling: null,
        },
        commercial: {
          quotedAmount: null,
          currency: "USD",
        },
        notes: "Unverified candidate placeholder; exact Inovance Automotive model designation and ratings remain null pending RFQ response.",
      },
    ],
  },
];
