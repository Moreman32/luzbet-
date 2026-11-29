import type {LabScriptV1} from './tv-editorial-contract.ts';
// Server-only RPC rpc_tv_editorial_broadcast; no browser/service_role bridge is provided.
export interface EditorialBroadcastLease {
 version:1;id:string;token:string;expires_at:string;script:LabScriptV1;dry_run:boolean;
}
export interface EditorialBroadcastAck {id:string;token:string;dry_run:boolean}
// Reserve is audience-scoped. Ack is idempotent and fenced; expired/unknown display is not replayed.
// Production delivery remains disabled until Broadcast Engine 2.0 is explicitly configured.
export const EDITORIAL_BROADCAST_CONTRACT_VERSION=1;
