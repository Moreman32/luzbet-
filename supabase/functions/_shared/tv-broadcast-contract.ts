import type {LabScriptV1} from './tv-editorial-contract.ts';
// Server-only rpc_tv_editorial_broadcast; these fencing credentials never reach TV clients.
export interface EditorialBroadcastLease {
 version:1;id:string;token:string;expires_at:string;script:LabScriptV1;dry_run:boolean;
}
export interface EditorialBroadcastReserve {audience:'public'|'office';dry_run?:boolean;hold_seconds?:number;plan_id?:string}
export interface EditorialBroadcastAck {id:string;token:string;dry_run:boolean}
export type EditorialBroadcastRenew=EditorialBroadcastAck;
// One lease per logical channel material, not per screen. Only completed coverage can trigger ack.
// An expired/unknown display never re-enters the queue automatically. renew is server-only.
export interface BroadcastFrame {
 id:string;kind:'dashboard'|'news'|'breaking'|'special'|'replay';duration:number;
 started_at:string;ends_at:string;segment_started_at?:string;page?:number;page_offset?:number;page_seconds?:number;
 intro_until?:string;resumed?:boolean;script?:Pick<LabScriptV1,'headline'|'body'|'program'>&Partial<LabScriptV1>;
}
export const EDITORIAL_BROADCAST_CONTRACT_VERSION=1;
export const BROADCAST_CLIENT_VERSION='broadcast-2.0.0';
