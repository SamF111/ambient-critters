// Purpose: Preserve the public squish request, authoritative handler and pending-cleanup interface.



export {
  consumePendingRequestSafely
} from "./squashingRequestState.js";

export {
  requestCritterSquishHit
} from "./squashingLocalRequests.js";

export {
  handleSquishHitRequestMessage
} from "./squashingAuthoritativeRequests.js";
