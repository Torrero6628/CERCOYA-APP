export const PLATFORM_COMMISSION_BPS = 1000;

export const PUBLIC_MAP_SERVICE_TYPES = ["taxi"] as const;

export const DRIVER_REQUIRED_DOCUMENTS = {
  taxi: [
    "driver_identity",
    "driving_license",
    "taxi_license",
    "vehicle_registration",
    "insurance",
    "itv",
  ],
  vtc: [
    "driver_identity",
    "driving_license",
    "vtc_authorization",
    "vehicle_registration",
    "insurance",
    "itv",
  ],
} as const;

export const REQUIRE_LOCAL_COMPLIANCE_REVIEW = true;

// Until the legal review for each municipality/province is signed off,
// the platform must not activate any driver or vehicle automatically.
export const REQUIRE_ADMIN_APPROVAL_BEFORE_DISPATCH = true;

// Public map locations are not exposed for VTC before the service is booked.
// VTC vehicles are only revealed through the assigned-trip flow after contract.
export const VTC_REQUIRES_PREBOOKING_BEFORE_LOCATION_DISCLOSURE = true;
