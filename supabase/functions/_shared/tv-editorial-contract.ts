// Future AI Lab interfaces only. This module performs no network requests or generation.
export type FactClass = 'confirmed' | 'observation' | 'fiction' | 'game_fact';
export interface UniverseContext {
 version: 1; audience: 'office' | 'public'; category: string;
 topic: string; restrictions: string[]; meta: {bytes:number;budget_bytes:number;estimated_tokens:number;truncated:boolean};
 [section:string]: unknown;
}
export interface PromptVersion {id:string;version:number;body:string;approved:boolean}
export interface EditorialScript {
 headline:string;classification:FactClass;
 segments:{text:string;fact_ids:string[];character_id?:string}[];
 format_id:string;context_version:1;prompt_id:string;prompt_version:number;
}
export interface QualityReview {approved:boolean;scores:Record<string,number>;reasons:string[];reviewer:string}
export interface ProviderUsage {provider:string;model:string;input_tokens:number;output_tokens:number;cost:string;currency:string}
export interface ExplicitBudget {approved_by:string;approved_at:string;max_cost:string;currency:string;personal_data_allowed:boolean}
export interface EditorialProvider {
 readonly id:string;
 generate(input:{context:UniverseContext;prompt:PromptVersion;budget:ExplicitBudget}):Promise<{script:EditorialScript;usage:ProviderUsage}>;
}
export const AI_EDITORIAL_STATE=Object.freeze({generation_enabled:false,providers:[],embeddings_enabled:false});

// AI Lab 1.0 uses a versioned transport for the existing presenter engine.
// The persisted generation job ID is the script ID; model output cannot forge it.
export interface LabScriptV1 {
 schema_version:1; headline:string;subtitle:string;summary:string;body:string;
 segments:{text:string;fact_ids:string[]}[];ticker:string;duration_seconds:number;
 program:string;studio:string;pose:string;emotion:'neutral'|'surprised'|'ironic'|'serious';intro:string;
 characters:string[];employee_mentions:string[];fact_ids:string[];event_ids:string[];
 fiction:true;priority:number;audience:'public'|'office';
}
export interface LabUsage {
 input_tokens:number;output_tokens:number;cached_tokens:number;reasoning_tokens:number;
}
export interface LabGeneration {
 id:string;experiment_id:string;script:LabScriptV1|null;
 status:'quoted'|'queued'|'running'|'succeeded'|'invalid'|'failed'|'unknown'|'cancelled';
 usage:LabUsage;cost:number;reserved:number;
 cost_status:'not_sent'|'pending'|'provider_reported'|'usage_estimate'|'upper_bound'|'unknown'|'not_billed'|'manual'|'owner_reconciled';
}
export const AI_LAB_STATE=Object.freeze({manual_generation:true,automatic_generation:false,automatic_publication:false,cron:false});
