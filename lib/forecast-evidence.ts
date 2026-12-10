import type { Forecast } from './types';

export const forecastTitles:Record<Forecast['mode'],string>={
  estimate:'Current-date demand estimate',
  historical:'Historical demand replay',
  live:'Observed-input demand forecast',
  unavailable:'Demand estimate unavailable',
};

export function forecastEvidence(mode:Forecast['mode']) {
  const inputBasis={estimate:'historical_profile',historical:'historical_observations',live:'external_service_declaration',unavailable:'unavailable'} as const;
  const qualifications={
    estimate:'Pickup inputs come from a historical weekly profile and recent weather. No current observed pickups are connected. Current-date accuracy has not been measured.',
    historical:'Historical observations are replayed at their original forecast origin. This response is not a current-date forecast or a new accuracy evaluation.',
    live:'The external service declares recent observed pickup inputs. Response freshness and grid completeness are checked; forecast accuracy has not been independently established.',
    unavailable:'No usable demand result is available. Historical benchmark scores do not substitute for a current estimate.',
  };
  return {inputBasis:inputBasis[mode],currentAccuracyEstablished:false as const,
    benchmarkWeightsVerified:false as const,qualification:qualifications[mode]};
}

export function errorReduction(error:number,reference:number) {
  if(!Number.isFinite(error)||!Number.isFinite(reference)||reference<=0)return null;
  return 100*(reference-error)/reference;
}
