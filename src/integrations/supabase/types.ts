export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          activity_type: string
          created_at: string
          duration_minutes: number
          id: string
          level: string | null
          operation_key: string | null
          operation_status: string | null
          result: Json | null
          score: number | null
          source_id: string | null
          source_type: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          created_at?: string
          duration_minutes?: number
          id?: string
          level?: string | null
          operation_key?: string | null
          operation_status?: string | null
          result?: Json | null
          score?: number | null
          source_id?: string | null
          source_type?: string | null
          title?: string
          user_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          level?: string | null
          operation_key?: string | null
          operation_status?: string | null
          result?: Json | null
          score?: number | null
          source_id?: string | null
          source_type?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_alert_dismissals: {
        Row: {
          alert_key: string
          dismissed_at: string
          dismissed_by: string
        }
        ComputedFields: never
        Insert: {
          alert_key: string
          dismissed_at?: string
          dismissed_by: string
        }
        Update: {
          alert_key?: string
          dismissed_at?: string
          dismissed_by?: string
        }
        Relationships: []
      }
      admin_email_connections: {
        Row: {
          connected_by: string
          created_at: string
          delta_link: string | null
          id: string
          mailbox_email: string
          provider: string
          refresh_token_encrypted: string
          revoked_at: string | null
          scopes: string[]
          token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          connected_by: string
          created_at?: string
          delta_link?: string | null
          id?: string
          mailbox_email: string
          provider: string
          refresh_token_encrypted: string
          revoked_at?: string | null
          scopes?: string[]
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          connected_by?: string
          created_at?: string
          delta_link?: string | null
          id?: string
          mailbox_email?: string
          provider?: string
          refresh_token_encrypted?: string
          revoked_at?: string | null
          scopes?: string[]
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      admin_email_messages: {
        Row: {
          body_text: string
          created_at: string
          from_address: string
          id: string
          internet_message_id: string | null
          is_read: boolean
          mailbox: string
          provider_conversation_id: string | null
          provider_message_id: string
          received_at: string
          subject: string
          to_addresses: string[]
        }
        ComputedFields: never
        Insert: {
          body_text?: string
          created_at?: string
          from_address: string
          id?: string
          internet_message_id?: string | null
          is_read?: boolean
          mailbox: string
          provider_conversation_id?: string | null
          provider_message_id: string
          received_at: string
          subject?: string
          to_addresses?: string[]
        }
        Update: {
          body_text?: string
          created_at?: string
          from_address?: string
          id?: string
          internet_message_id?: string | null
          is_read?: boolean
          mailbox?: string
          provider_conversation_id?: string | null
          provider_message_id?: string
          received_at?: string
          subject?: string
          to_addresses?: string[]
        }
        Relationships: []
      }
      admin_email_oauth_states: {
        Row: {
          created_at: string
          expires_at: string
          nonce: string
          user_id: string
          verifier_encrypted: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          nonce: string
          user_id: string
          verifier_encrypted: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          nonce?: string
          user_id?: string
          verifier_encrypted?: string
        }
        Relationships: []
      }
      admin_email_replies: {
        Row: {
          body_text: string
          created_at: string
          from_email: string
          id: string
          last_error: string | null
          parent_message_id: string
          recipient_email: string
          request_id: string
          resend_email_id: string | null
          sent_at: string | null
          sent_by: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body_text: string
          created_at?: string
          from_email: string
          id?: string
          last_error?: string | null
          parent_message_id: string
          recipient_email: string
          request_id: string
          resend_email_id?: string | null
          sent_at?: string | null
          sent_by: string
          status?: string
          subject: string
        }
        Update: {
          body_text?: string
          created_at?: string
          from_email?: string
          id?: string
          last_error?: string | null
          parent_message_id?: string
          recipient_email?: string
          request_id?: string
          resend_email_id?: string | null
          sent_at?: string | null
          sent_by?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_email_replies_parent_message_id_fkey"
            columns: ["parent_message_id"]
            isOneToOne: false
            referencedRelation: "admin_email_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_recovery_points: {
        Row: {
          branch_name: string
          commit_sha: string
          created_at: string
          created_by: string | null
          description: string
          environment: string
          id: string
          repository: string
          source_pr: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          branch_name: string
          commit_sha: string
          created_at?: string
          created_by?: string | null
          description?: string
          environment?: string
          id?: string
          repository: string
          source_pr?: number | null
          title: string
        }
        Update: {
          branch_name?: string
          commit_sha?: string
          created_at?: string
          created_by?: string | null
          description?: string
          environment?: string
          id?: string
          repository?: string
          source_pr?: number | null
          title?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          feedback: string | null
          fluency_score: number | null
          grammar_score: number | null
          id: string
          messages: NonNullable<Json>
          scenario: string
          topic: string
          updated_at: string
          user_id: string
          vocabulary_score: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback?: string | null
          fluency_score?: number | null
          grammar_score?: number | null
          id?: string
          messages?: NonNullable<Json>
          scenario?: string
          topic?: string
          updated_at?: string
          user_id: string
          vocabulary_score?: number | null
        }
        Update: {
          created_at?: string
          feedback?: string | null
          fluency_score?: number | null
          grammar_score?: number | null
          id?: string
          messages?: NonNullable<Json>
          scenario?: string
          topic?: string
          updated_at?: string
          user_id?: string
          vocabulary_score?: number | null
        }
        Relationships: []
      }
      ai_credit_topups: {
        Row: {
          added_at: string
          amount_usd: number
          created_at: string
          created_by: string | null
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          amount_usd: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
        }
        Update: {
          added_at?: string
          amount_usd?: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
        }
        Relationships: []
      }
      ai_limits: {
        Row: {
          cache_ttl_seconds: number
          daily_limit: number
          enabled: boolean
          global_max_concurrent: number | null
          max_concurrent: number
          min_interval_seconds: number
          monthly_limit: number
          operation: string
          premium_daily_limit: number
          premium_monthly_limit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cache_ttl_seconds?: number
          daily_limit: number
          enabled?: boolean
          global_max_concurrent?: number | null
          max_concurrent?: number
          min_interval_seconds?: number
          monthly_limit: number
          operation: string
          premium_daily_limit: number
          premium_monthly_limit: number
          updated_at?: string
        }
        Update: {
          cache_ttl_seconds?: number
          daily_limit?: number
          enabled?: boolean
          global_max_concurrent?: number | null
          max_concurrent?: number
          min_interval_seconds?: number
          monthly_limit?: number
          operation?: string
          premium_daily_limit?: number
          premium_monthly_limit?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_response_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          hit_count: number
          last_hit_at: string | null
          model: string
          operation: string
          response_text: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          hit_count?: number
          last_hit_at?: string | null
          model: string
          operation: string
          response_text: string
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          hit_count?: number
          last_hit_at?: string | null
          model?: string
          operation?: string
          response_text?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_ms: number | null
          error_code: string | null
          error_message: string | null
          estimated_cost: number | null
          first_chunk_ms: number | null
          id: string
          input_tokens: number | null
          model: string
          operation: string
          output_tokens: number | null
          request_hash: string | null
          status: string
          success: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          estimated_cost?: number | null
          first_chunk_ms?: number | null
          id?: string
          input_tokens?: number | null
          model?: string
          operation: string
          output_tokens?: number | null
          request_hash?: string | null
          status?: string
          success?: boolean | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          estimated_cost?: number | null
          first_chunk_ms?: number | null
          id?: string
          input_tokens?: number | null
          model?: string
          operation?: string
          output_tokens?: number | null
          request_hash?: string | null
          status?: string
          success?: boolean | null
          user_id?: string
        }
        Relationships: []
      }
      assessment_evidence: {
        Row: {
          assessment_session_id: string
          created_at: string
          evaluated_by: string
          evidence_quality: number
          evidence_type: string | null
          id: string
          item_cefr: string | null
          metadata: NonNullable<Json>
          model_version: string | null
          polarity: string | null
          raw_score: number
          rubric_version: string
          sample_weight: number
          skill: string
          source_id: string | null
          source_item_id: string | null
          source_reliability: number
          source_type: string
          subskill: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_session_id: string
          created_at?: string
          evaluated_by: string
          evidence_quality: number
          evidence_type?: string | null
          id?: string
          item_cefr?: string | null
          metadata?: NonNullable<Json>
          model_version?: string | null
          polarity?: string | null
          raw_score: number
          rubric_version: string
          sample_weight?: number
          skill: string
          source_id?: string | null
          source_item_id?: string | null
          source_reliability: number
          source_type: string
          subskill?: string | null
          user_id: string
        }
        Update: {
          assessment_session_id?: string
          created_at?: string
          evaluated_by?: string
          evidence_quality?: number
          evidence_type?: string | null
          id?: string
          item_cefr?: string | null
          metadata?: NonNullable<Json>
          model_version?: string | null
          polarity?: string | null
          raw_score?: number
          rubric_version?: string
          sample_weight?: number
          skill?: string
          source_id?: string | null
          source_item_id?: string | null
          source_reliability?: number
          source_type?: string
          subskill?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_evidence_session_owner_fkey"
            columns: ["assessment_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assessment_sessions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "assessment_evidence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_sessions: {
        Row: {
          assessment_type: string
          completed_at: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          overall_cefr: string | null
          overall_confidence: number | null
          overall_score: number | null
          rubric_version: string
          ruleset_version: string
          source_id: string | null
          source_type: string | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_type: string
          completed_at?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          overall_cefr?: string | null
          overall_confidence?: number | null
          overall_score?: number | null
          rubric_version: string
          ruleset_version: string
          source_id?: string | null
          source_type?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assessment_type?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          overall_cefr?: string | null
          overall_confidence?: number | null
          overall_score?: number | null
          rubric_version?: string
          ruleset_version?: string
          source_id?: string | null
          source_type?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_skill_results: {
        Row: {
          assessed_at: string
          assessment_session_id: string
          cefr_level: string
          confidence_score: number | null
          created_at: string
          evidence_count: number
          id: string
          rule_version: string
          score: number | null
          skill: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string
          assessment_session_id: string
          cefr_level: string
          confidence_score?: number | null
          created_at?: string
          evidence_count?: number
          id?: string
          rule_version: string
          score?: number | null
          skill: string
          user_id: string
        }
        Update: {
          assessed_at?: string
          assessment_session_id?: string
          cefr_level?: string
          confidence_score?: number | null
          created_at?: string
          evidence_count?: number
          id?: string
          rule_version?: string
          score?: number | null
          skill?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_skill_results_session_owner_fkey"
            columns: ["assessment_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assessment_sessions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "assessment_skill_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_reading_variants: {
        Row: {
          category: string
          content: NonNullable<Json>
          created_at: string
          day: string
          level: string
          style: string
        }
        ComputedFields: never
        Insert: {
          category: string
          content: NonNullable<Json>
          created_at?: string
          day: string
          level: string
          style: string
        }
        Update: {
          category?: string
          content?: NonNullable<Json>
          created_at?: string
          day?: string
          level?: string
          style?: string
        }
        Relationships: []
      }
      daily_readings: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          day: string
          level: string
          theme: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          day: string
          level: string
          theme: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          day?: string
          level?: string
          theme?: string
        }
        Relationships: []
      }
      diamond_cycles: {
        Row: {
          cycle: number
          granted_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cycle: number
          granted_at?: string
          id?: string
          user_id: string
        }
        Update: {
          cycle?: number
          granted_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diamond_cycles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_campaign_deliveries: {
        Row: {
          campaign: string
          created_at: string
          id: string
          idempotency_key: string
          last_error: string | null
          recipient_email: string
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign: string
          created_at?: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          recipient_email: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          campaign?: string
          created_at?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          recipient_email?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      english_adventure_checkpoints: {
        Row: {
          adventure_id: string
          choices: NonNullable<Json>
          completed: boolean
          completed_activity_ids: string[]
          current_step: number
          decisions: NonNullable<Json>
          recovered: number
          revision: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adventure_id: string
          choices?: NonNullable<Json>
          completed?: boolean
          completed_activity_ids?: string[]
          current_step?: number
          decisions?: NonNullable<Json>
          recovered?: number
          revision?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          adventure_id?: string
          choices?: NonNullable<Json>
          completed?: boolean
          completed_activity_ids?: string[]
          current_step?: number
          decisions?: NonNullable<Json>
          recovered?: number
          revision?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      english_adventure_xp_awards: {
        Row: {
          awarded_at: string
          level: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          level: string
          user_id: string
          xp?: number
        }
        Update: {
          awarded_at?: string
          level?: string
          user_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "english_adventure_xp_awards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlements: {
        Row: {
          created_at: string
          expires_at: string | null
          feature: string
          granted_at: string
          id: string
          plan: string
          revoked_at: string | null
          source_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          feature: string
          granted_at?: string
          id?: string
          plan: string
          revoked_at?: string | null
          source_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          feature?: string
          granted_at?: string
          id?: string
          plan?: string
          revoked_at?: string | null
          source_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_source_subscription_id_fkey"
            columns: ["source_subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      flashcards: {
        Row: {
          answer: string | null
          card_type: string | null
          created_at: string
          created_by: string | null
          definition: string
          difficulty: string
          example: string
          id: string
          lesson_id: string | null
          listen_text: string | null
          prompt: string | null
          pronunciation: string
          sort_order: number | null
          translation: string
          word: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          card_type?: string | null
          created_at?: string
          created_by?: string | null
          definition?: string
          difficulty?: string
          example?: string
          id?: string
          lesson_id?: string | null
          listen_text?: string | null
          prompt?: string | null
          pronunciation?: string
          sort_order?: number | null
          translation: string
          word: string
        }
        Update: {
          answer?: string | null
          card_type?: string | null
          created_at?: string
          created_by?: string | null
          definition?: string
          difficulty?: string
          example?: string
          id?: string
          lesson_id?: string | null
          listen_text?: string | null
          prompt?: string | null
          pronunciation?: string
          sort_order?: number | null
          translation?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_session_logs: {
        Row: {
          activity: string | null
          created_at: string
          day: string
          ended_at: string
          minutes: number
          partial: boolean
          preset: string
          session_key: string
          started_at: string | null
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          created_at?: string
          day: string
          ended_at: string
          minutes: number
          partial?: boolean
          preset: string
          session_key: string
          started_at?: string | null
          task_id?: string | null
          user_id: string
        }
        Update: {
          activity?: string | null
          created_at?: string
          day?: string
          ended_at?: string
          minutes?: number
          partial?: boolean
          preset?: string
          session_key?: string
          started_at?: string | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_session_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_timer_state: {
        Row: {
          revision: number
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          revision?: number
          state?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          revision?: number
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_timer_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_events: {
        Row: {
          created_at: string
          event: string
          id: string
          level: string | null
          plan: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          level?: string | null
          plan?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          level?: string | null
          plan?: string | null
          user_id?: string
        }
        Relationships: []
      }
      home_media_settings: {
        Row: {
          image_url: string
          setting_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          image_url: string
          setting_key: string
          updated_at?: string
        }
        Update: {
          image_url?: string
          setting_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      landing_daily_stats: {
        Row: {
          count: number
          day: string
          event: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          event: string
        }
        Update: {
          count?: number
          day?: string
          event?: string
        }
        Relationships: []
      }
      learning_errors: {
        Row: {
          assessment_evidence_id: string | null
          assessment_session_id: string | null
          category: string
          corrected_text: string
          error_type: string
          explanation: string
          first_detected: string
          frequency: number
          id: string
          last_detected: string
          last_reviewed_at: string | null
          next_review_at: string
          original_text: string
          review_step: number
          severity: string
          skill: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_evidence_id?: string | null
          assessment_session_id?: string | null
          category: string
          corrected_text: string
          error_type: string
          explanation?: string
          first_detected?: string
          frequency?: number
          id?: string
          last_detected?: string
          last_reviewed_at?: string | null
          next_review_at?: string
          original_text: string
          review_step?: number
          severity?: string
          skill: string
          source?: string
          user_id: string
        }
        Update: {
          assessment_evidence_id?: string | null
          assessment_session_id?: string | null
          category?: string
          corrected_text?: string
          error_type?: string
          explanation?: string
          first_detected?: string
          frequency?: number
          id?: string
          last_detected?: string
          last_reviewed_at?: string | null
          next_review_at?: string
          original_text?: string
          review_step?: number
          severity?: string
          skill?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_errors_assessment_evidence_owner_fkey"
            columns: ["assessment_evidence_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assessment_evidence"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "learning_errors_assessment_session_owner_fkey"
            columns: ["assessment_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assessment_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      learning_profile: {
        Row: {
          common_errors: string[]
          created_at: string
          id: string
          learning_preferences: NonNullable<Json>
          strengths: string[]
          updated_at: string
          user_id: string
          weaknesses: string[]
        }
        ComputedFields: never
        Insert: {
          common_errors?: string[]
          created_at?: string
          id?: string
          learning_preferences?: NonNullable<Json>
          strengths?: string[]
          updated_at?: string
          user_id: string
          weaknesses?: string[]
        }
        Update: {
          common_errors?: string[]
          created_at?: string
          id?: string
          learning_preferences?: NonNullable<Json>
          strengths?: string[]
          updated_at?: string
          user_id?: string
          weaknesses?: string[]
        }
        Relationships: []
      }
      lesson_content_templates: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          curriculum_key: string
          prompt_hash: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          curriculum_key: string
          prompt_hash: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          curriculum_key?: string
          prompt_hash?: string
        }
        Relationships: []
      }
      lesson_video_captions: {
        Row: {
          created_at: string
          curriculum_key: string
          id: string
          language: string
          updated_at: string
          updated_by: string | null
          vtt_content: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          curriculum_key: string
          id?: string
          language: string
          updated_at?: string
          updated_by?: string | null
          vtt_content: string
        }
        Update: {
          created_at?: string
          curriculum_key?: string
          id?: string
          language?: string
          updated_at?: string
          updated_by?: string | null
          vtt_content?: string
        }
        Relationships: []
      }
      lesson_videos: {
        Row: {
          approved_at: string
          approved_by: string | null
          curriculum_key: string
          video_seconds: number | null
          video_url: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          curriculum_key: string
          video_seconds?: number | null
          video_url: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          curriculum_key?: string
          video_seconds?: number | null
          video_url?: string
        }
        Relationships: []
      }
      lessons: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          curriculum_key: string | null
          generated: boolean
          id: string
          level: string
          objective: string
          position_in_unit: number
          skill: string
          sort_order: number
          summary: string
          title: string
          transcript: string
          transcript_pt: string
          unit_number: number
          updated_at: string
          video_duration_seconds: number
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          curriculum_key?: string | null
          generated?: boolean
          id?: string
          level?: string
          objective?: string
          position_in_unit?: number
          skill?: string
          sort_order?: number
          summary?: string
          title: string
          transcript?: string
          transcript_pt?: string
          unit_number?: number
          updated_at?: string
          video_duration_seconds?: number
          video_url?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          curriculum_key?: string | null
          generated?: boolean
          id?: string
          level?: string
          objective?: string
          position_in_unit?: number
          skill?: string
          sort_order?: number
          summary?: string
          title?: string
          transcript?: string
          transcript_pt?: string
          unit_number?: number
          updated_at?: string
          video_duration_seconds?: number
          video_url?: string | null
        }
        Relationships: []
      }
      level_intro_videos: {
        Row: {
          level: string
          updated_at: string
          updated_by: string | null
          video_url: string
        }
        ComputedFields: never
        Insert: {
          level: string
          updated_at?: string
          updated_by?: string | null
          video_url: string
        }
        Update: {
          level?: string
          updated_at?: string
          updated_by?: string | null
          video_url?: string
        }
        Relationships: []
      }
      life_decisions: {
        Row: {
          analysis: string | null
          chosen_option_id: string | null
          context: string
          created_at: string
          criteria: NonNullable<Json>
          id: string
          options: NonNullable<Json>
          ratings: NonNullable<Json>
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          analysis?: string | null
          chosen_option_id?: string | null
          context?: string
          created_at?: string
          criteria?: NonNullable<Json>
          id?: string
          options?: NonNullable<Json>
          ratings?: NonNullable<Json>
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          analysis?: string | null
          chosen_option_id?: string | null
          context?: string
          created_at?: string
          criteria?: NonNullable<Json>
          id?: string
          options?: NonNullable<Json>
          ratings?: NonNullable<Json>
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      life_habit_logs: {
        Row: {
          created_at: string
          day: string
          habit_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          habit_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          habit_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_habit_logs_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "life_habits"
            referencedColumns: ["id"]
          },
        ]
      }
      life_habits: {
        Row: {
          archived_at: string | null
          category: string | null
          created_at: string
          frequency: string
          id: string
          linked: string | null
          times_per_week: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category?: string | null
          created_at?: string
          frequency?: string
          id?: string
          linked?: string | null
          times_per_week?: number | null
          title: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          category?: string | null
          created_at?: string
          frequency?: string
          id?: string
          linked?: string | null
          times_per_week?: number | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      life_priorities: {
        Row: {
          day: string
          done_at: string | null
          text: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          done_at?: string | null
          text: string
          updated_at?: string
          user_id: string
        }
        Update: {
          day?: string
          done_at?: string | null
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      life_tasks: {
        Row: {
          created_at: string
          day: string
          done_at: string | null
          goal_id: string | null
          id: string
          priority: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          done_at?: string | null
          goal_id?: string | null
          id?: string
          priority?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          done_at?: string | null
          goal_id?: string | null
          id?: string
          priority?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "life_tasks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "plus_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      listening_sentence_checkpoints: {
        Row: {
          duration_minutes: number
          operation_key: string
          result: NonNullable<Json>
          round: number
          track_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          duration_minutes?: number
          operation_key: string
          result: NonNullable<Json>
          round: number
          track_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          duration_minutes?: number
          operation_key?: string
          result?: NonNullable<Json>
          round?: number
          track_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listening_sentence_checkpoints_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pedagogical_dual_write_failures: {
        Row: {
          attempt_count: number
          completed_at: string | null
          error_code: string
          first_failed_at: string
          id: string
          idempotency_key: string
          last_error_message: string | null
          last_failed_at: string
          next_retry_at: string | null
          processing_started_at: string | null
          resolved_at: string | null
          source_id: string | null
          source_type: string
          stage: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          completed_at?: string | null
          error_code: string
          first_failed_at?: string
          id?: string
          idempotency_key: string
          last_error_message?: string | null
          last_failed_at?: string
          next_retry_at?: string | null
          processing_started_at?: string | null
          resolved_at?: string | null
          source_id?: string | null
          source_type: string
          stage: string
          status?: string
          user_id: string
        }
        Update: {
          attempt_count?: number
          completed_at?: string | null
          error_code?: string
          first_failed_at?: string
          id?: string
          idempotency_key?: string
          last_error_message?: string | null
          last_failed_at?: string
          next_retry_at?: string | null
          processing_started_at?: string | null
          resolved_at?: string | null
          source_id?: string | null
          source_type?: string
          stage?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedagogical_dual_write_failures_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permanent_jewel_awards: {
        Row: {
          granted_at: string
          id: string
          jewel_code: string
          jewel_index: number
          rule_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          id?: string
          jewel_code: string
          jewel_index: number
          rule_version?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          id?: string
          jewel_code?: string
          jewel_index?: number
          rule_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "permanent_jewel_awards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plus_goal_milestones: {
        Row: {
          created_at: string
          done_at: string | null
          goal_id: string
          id: string
          position: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          goal_id: string
          id?: string
          position?: number
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          goal_id?: string
          id?: string
          position?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plus_goal_milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "plus_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      plus_goal_steps: {
        Row: {
          created_at: string
          day: string
          done_at: string | null
          goal_id: string
          id: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          done_at?: string | null
          goal_id: string
          id?: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          done_at?: string | null
          goal_id?: string
          id?: string
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plus_goal_steps_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "plus_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      plus_goals: {
        Row: {
          archived_at: string | null
          area: string
          created_at: string
          deadline: string | null
          description: string | null
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          area?: string
          created_at?: string
          deadline?: string | null
          description?: string | null
          id?: string
          title: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          area?: string
          created_at?: string
          deadline?: string | null
          description?: string | null
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      premium_campaign_grants: {
        Row: {
          campaign_id: string
          expires_at: string
          granted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          expires_at: string
          granted_at?: string
          user_id: string
        }
        Update: {
          campaign_id?: string
          expires_at?: string
          granted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_campaign_grants_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "premium_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_campaigns: {
        Row: {
          days: number
          enabled: boolean
          ends_at: string | null
          id: string
          slots: number | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          days: number
          enabled?: boolean
          ends_at?: string | null
          id: string
          slots?: number | null
          starts_at: string
        }
        Update: {
          days?: number
          enabled?: boolean
          ends_at?: string | null
          id?: string
          slots?: number | null
          starts_at?: string
        }
        Relationships: []
      }
      premium_lesson_videos: {
        Row: {
          curriculum_key: string
          title: string | null
          updated_at: string
          updated_by: string | null
          video_url: string
        }
        ComputedFields: never
        Insert: {
          curriculum_key: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          video_url: string
        }
        Update: {
          curriculum_key?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          video_url?: string
        }
        Relationships: []
      }
      premium_level_videos: {
        Row: {
          created_at: string
          id: string
          kind: string
          level: string
          sort_order: number
          thumbnail_url: string | null
          title: string
          updated_by: string | null
          video_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          level: string
          sort_order?: number
          thumbnail_url?: string | null
          title: string
          updated_by?: string | null
          video_url: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          level?: string
          sort_order?: number
          thumbnail_url?: string | null
          title?: string
          updated_by?: string | null
          video_url?: string
        }
        Relationships: []
      }
      premium_video_captions: {
        Row: {
          background_color: string
          background_opacity: number
          created_at: string
          font_size: number
          id: string
          language: string
          text_color: string
          updated_at: string
          updated_by: string | null
          video_id: string
          vtt_content: string
        }
        ComputedFields: never
        Insert: {
          background_color?: string
          background_opacity?: number
          created_at?: string
          font_size?: number
          id?: string
          language: string
          text_color?: string
          updated_at?: string
          updated_by?: string | null
          video_id: string
          vtt_content: string
        }
        Update: {
          background_color?: string
          background_opacity?: number
          created_at?: string
          font_size?: number
          id?: string
          language?: string
          text_color?: string
          updated_at?: string
          updated_by?: string | null
          video_id?: string
          vtt_content?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_video_captions_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "premium_level_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_video_comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_video_comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "premium_video_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_video_comments: {
        Row: {
          author_name: string
          body: string
          created_at: string
          id: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          author_name: string
          body: string
          created_at?: string
          id?: string
          user_id: string
          video_id: string
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_video_comments_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "premium_level_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_video_likes: {
        Row: {
          created_at: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          video_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_video_likes_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "premium_level_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_video_views: {
        Row: {
          created_at: string
          day: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          user_id: string
          video_id: string
        }
        Update: {
          created_at?: string
          day?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_video_views_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "premium_level_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string | null
          created_at: string
          daily_minutes: number
          email: string | null
          goal: string
          id: string
          last_activity_date: string | null
          league_opt_in: boolean
          level: string
          max_level: string
          name: string
          onboarding_completed: boolean
          phone: string | null
          plan: string
          plan_expires_at: string | null
          plan_interval: string | null
          plan_started_at: string | null
          streak_days: number
          streak_freeze_used_on: string | null
          study_days: string[]
          study_days_per_week: number | null
          study_focus: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          daily_minutes?: number
          email?: string | null
          goal?: string
          id: string
          last_activity_date?: string | null
          league_opt_in?: boolean
          level?: string
          max_level?: string
          name?: string
          onboarding_completed?: boolean
          phone?: string | null
          plan?: string
          plan_expires_at?: string | null
          plan_interval?: string | null
          plan_started_at?: string | null
          streak_days?: number
          streak_freeze_used_on?: string | null
          study_days?: string[]
          study_days_per_week?: number | null
          study_focus?: string | null
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          daily_minutes?: number
          email?: string | null
          goal?: string
          id?: string
          last_activity_date?: string | null
          league_opt_in?: boolean
          level?: string
          max_level?: string
          name?: string
          onboarding_completed?: boolean
          phone?: string | null
          plan?: string
          plan_expires_at?: string | null
          plan_interval?: string | null
          plan_started_at?: string | null
          streak_days?: number
          streak_freeze_used_on?: string | null
          study_days?: string[]
          study_days_per_week?: number | null
          study_focus?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      progress: {
        Row: {
          grammar_score: number
          id: string
          level: string | null
          listening_score: number
          reading_score: number
          recorded_at: string
          speaking_score: number
          user_id: string
          vocabulary_score: number
          writing_score: number
        }
        ComputedFields: never
        Insert: {
          grammar_score?: number
          id?: string
          level?: string | null
          listening_score?: number
          reading_score?: number
          recorded_at?: string
          speaking_score?: number
          user_id: string
          vocabulary_score?: number
          writing_score?: number
        }
        Update: {
          grammar_score?: number
          id?: string
          level?: string | null
          listening_score?: number
          reading_score?: number
          recorded_at?: string
          speaking_score?: number
          user_id?: string
          vocabulary_score?: number
          writing_score?: number
        }
        Relationships: []
      }
      push_cron_attempts: {
        Row: {
          created_at: string
          devices: number
          duration_ms: number | null
          error: string | null
          failed: number
          http_status: number | null
          request_id: string
          requested_kind: string
          resolved_kind: string | null
          sent: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          devices?: number
          duration_ms?: number | null
          error?: string | null
          failed?: number
          http_status?: number | null
          request_id: string
          requested_kind?: string
          resolved_kind?: string | null
          sent?: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          devices?: number
          duration_ms?: number | null
          error?: string | null
          failed?: number
          http_status?: number | null
          request_id?: string
          requested_kind?: string
          resolved_kind?: string | null
          sent?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_cron_key: {
        Row: {
          id: number
          key: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          key?: string
        }
        Update: {
          id?: number
          key?: string
        }
        Relationships: []
      }
      push_runs: {
        Row: {
          created_at: string
          devices: number
          duration_ms: number | null
          error: string | null
          failed: number
          id: string
          kind: string
          removed: number
          sent: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          devices?: number
          duration_ms?: number | null
          error?: string | null
          failed?: number
          id?: string
          kind: string
          removed?: number
          sent?: number
        }
        Update: {
          created_at?: string
          devices?: number
          duration_ms?: number | null
          error?: string | null
          failed?: number
          id?: string
          kind?: string
          removed?: number
          sent?: number
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      quiz_results: {
        Row: {
          attempt_key: string | null
          correct_count: number
          created_at: string
          details: NonNullable<Json>
          id: string
          lesson_id: string | null
          score: number
          total_questions: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_key?: string | null
          correct_count?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          lesson_id?: string | null
          score?: number
          total_questions?: number
          user_id: string
        }
        Update: {
          attempt_key?: string | null
          correct_count?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          lesson_id?: string | null
          score?: number
          total_questions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_results_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          correct_answer: string
          created_at: string
          created_by: string | null
          explanation: string
          id: string
          lesson_id: string
          options: NonNullable<Json>
          pedagogical_skill: string | null
          question: string
          question_type: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          correct_answer: string
          created_at?: string
          created_by?: string | null
          explanation?: string
          id?: string
          lesson_id: string
          options?: NonNullable<Json>
          pedagogical_skill?: string | null
          question: string
          question_type?: string
          sort_order?: number
        }
        Update: {
          correct_answer?: string
          created_at?: string
          created_by?: string | null
          explanation?: string
          id?: string
          lesson_id?: string
          options?: NonNullable<Json>
          pedagogical_skill?: string | null
          question?: string
          question_type?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      reactivation_email_deliveries: {
        Row: {
          clicked_at: string | null
          created_at: string
          delivered_at: string | null
          id: string
          inactivity_cycle_key: string
          last_error: string | null
          milestone_days: number
          opened_at: string | null
          provider_message_id: string | null
          recipient_email: string
          scheduled_at: string | null
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clicked_at?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          inactivity_cycle_key: string
          last_error?: string | null
          milestone_days: number
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clicked_at?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          inactivity_cycle_key?: string
          last_error?: string | null
          milestone_days?: number
          opened_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          scheduled_at?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reading_content_history: {
        Row: {
          created_at: string
          level: string
          month_start: string
          normalized_text: string
          source_key: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          level: string
          month_start: string
          normalized_text: string
          source_key?: string
          title: string
        }
        Update: {
          created_at?: string
          level?: string
          month_start?: string
          normalized_text?: string
          source_key?: string
          title?: string
        }
        Relationships: []
      }
      real_life_challenge_progress: {
        Row: {
          completed: boolean
          completed_at: string
          lesson_key: string
          selected_option_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string
          lesson_key: string
          selected_option_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string
          lesson_key?: string
          selected_option_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          balance_txn_id: string | null
          clicked_at: string | null
          code: string
          converted_at: string | null
          created_at: string
          id: string
          note: string | null
          referred_id: string
          referrer_id: string
          reversal_txn_id: string | null
          reward_amount_cents: number | null
          reward_plan: string | null
          source_charge_id: string | null
          source_invoice_id: string | null
          status: string
          updated_at: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          balance_txn_id?: string | null
          clicked_at?: string | null
          code: string
          converted_at?: string | null
          created_at?: string
          id?: string
          note?: string | null
          referred_id: string
          referrer_id: string
          reversal_txn_id?: string | null
          reward_amount_cents?: number | null
          reward_plan?: string | null
          source_charge_id?: string | null
          source_invoice_id?: string | null
          status?: string
          updated_at?: string
          used_at?: string | null
        }
        Update: {
          balance_txn_id?: string | null
          clicked_at?: string | null
          code?: string
          converted_at?: string | null
          created_at?: string
          id?: string
          note?: string | null
          referred_id?: string
          referrer_id?: string
          reversal_txn_id?: string | null
          reward_amount_cents?: number | null
          reward_plan?: string | null
          source_charge_id?: string | null
          source_invoice_id?: string | null
          status?: string
          updated_at?: string
          used_at?: string | null
        }
        Relationships: []
      }
      server_errors: {
        Row: {
          area: string
          created_at: string
          id: string
          message: string
        }
        ComputedFields: never
        Insert: {
          area: string
          created_at?: string
          id?: string
          message: string
        }
        Update: {
          area?: string
          created_at?: string
          id?: string
          message?: string
        }
        Relationships: []
      }
      speaking_turn_timings: {
        Row: {
          created_at: string
          first_audio_ms: number | null
          first_text_ms: number | null
          id: string
          transcribe_ms: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_audio_ms?: number | null
          first_text_ms?: number | null
          id?: string
          transcribe_ms?: number | null
          user_id?: string
        }
        Update: {
          created_at?: string
          first_audio_ms?: number | null
          first_text_ms?: number | null
          id?: string
          transcribe_ms?: number | null
          user_id?: string
        }
        Relationships: []
      }
      stripe_customers: {
        Row: {
          created_at: string
          stripe_customer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          stripe_customer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          stripe_customer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_customers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_webhook_events: {
        Row: {
          duration_ms: number | null
          error_message: string | null
          event_id: string
          event_type: string
          processed_at: string | null
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          duration_ms?: number | null
          error_message?: string | null
          event_id: string
          event_type: string
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Update: {
          duration_ms?: number | null
          error_message?: string | null
          event_id?: string
          event_type?: string
          processed_at?: string | null
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      student_error_events: {
        Row: {
          action: string
          area: string
          cause: string
          code: string | null
          created_at: string
          id: string
          level: string | null
          plan: string | null
          screen: string
          status: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          area: string
          cause: string
          code?: string | null
          created_at?: string
          id?: string
          level?: string | null
          plan?: string | null
          screen: string
          status?: number | null
          user_id: string
        }
        Update: {
          action?: string
          area?: string
          cause?: string
          code?: string | null
          created_at?: string
          id?: string
          level?: string | null
          plan?: string | null
          screen?: string
          status?: number | null
          user_id?: string
        }
        Relationships: []
      }
      study_days: {
        Row: {
          created_at: string
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          plan: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          started_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          started_at?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          plan?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_flashcards: {
        Row: {
          created_at: string
          flashcard_id: string
          id: string
          interval_days: number
          last_rating: string | null
          last_reviewed_at: string | null
          mastery_level: number
          next_review_date: string
          times_reviewed: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flashcard_id: string
          id?: string
          interval_days?: number
          last_rating?: string | null
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_date?: string
          times_reviewed?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          flashcard_id?: string
          id?: string
          interval_days?: number
          last_rating?: string | null
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_date?: string
          times_reviewed?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_flashcards_flashcard_id_fkey"
            columns: ["flashcard_id"]
            isOneToOne: false
            referencedRelation: "flashcards"
            referencedColumns: ["id"]
          },
        ]
      }
      user_lessons: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          lesson_id: string
          progress: number
          updated_at: string
          user_id: string
          video_completed_at: string | null
          video_progress: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          lesson_id: string
          progress?: number
          updated_at?: string
          user_id: string
          video_completed_at?: string | null
          video_progress?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          lesson_id?: string
          progress?: number
          updated_at?: string
          user_id?: string
          video_completed_at?: string | null
          video_progress?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_lessons_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_session_heartbeats: {
        Row: {
          accumulated_seconds: number
          last_seen_at: string
          session_id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accumulated_seconds?: number
          last_seen_at?: string
          session_id: string
          started_at?: string
          user_id: string
        }
        Update: {
          accumulated_seconds?: number
          last_seen_at?: string
          session_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_vocabulary: {
        Row: {
          created_at: string
          id: string
          is_difficult: boolean
          last_reviewed_at: string | null
          mastery_level: number
          next_review_at: string | null
          times_reviewed: number
          user_id: string
          word_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_difficult?: boolean
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_at?: string | null
          times_reviewed?: number
          user_id: string
          word_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_difficult?: boolean
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_at?: string | null
          times_reviewed?: number
          user_id?: string
          word_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_vocabulary_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "vocabulary"
            referencedColumns: ["id"]
          },
        ]
      }
      vocabulary: {
        Row: {
          batch_key: string | null
          category: string
          created_at: string
          created_by: string | null
          difficulty: string
          example: string
          id: string
          lesson_id: string | null
          level: string | null
          meaning: string
          offered_for: string | null
          pronunciation: string
          translation: string
          word: string
        }
        ComputedFields: never
        Insert: {
          batch_key?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          difficulty?: string
          example?: string
          id?: string
          lesson_id?: string | null
          level?: string | null
          meaning?: string
          offered_for?: string | null
          pronunciation?: string
          translation: string
          word: string
        }
        Update: {
          batch_key?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          difficulty?: string
          example?: string
          id?: string
          lesson_id?: string | null
          level?: string | null
          meaning?: string
          offered_for?: string | null
          pronunciation?: string
          translation?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocabulary_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connections: {
        Row: {
          connected_at: string
          created_at: string
          phone_number: string
          revoked_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string
          created_at?: string
          phone_number: string
          revoked_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_at?: string
          created_at?: string
          phone_number?: string
          revoked_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_link_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_message_events: {
        Row: {
          phone_number: string | null
          processed_at: string | null
          provider_message_id: string
          received_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          phone_number?: string | null
          processed_at?: string | null
          provider_message_id: string
          received_at?: string
          status?: string
        }
        Update: {
          phone_number?: string | null
          processed_at?: string | null
          provider_message_id?: string
          received_at?: string
          status?: string
        }
        Relationships: []
      }
      writing_submissions: {
        Row: {
          clarity_score: number
          corrected_text: string
          created_at: string
          explanations: NonNullable<Json>
          grammar_score: number
          id: string
          idempotency_key: string
          model_version: string
          natural_text: string
          original_text: string
          prompt: string
          rubric_version: string
          suggestions: NonNullable<Json>
          user_id: string
          vocabulary_score: number
        }
        ComputedFields: never
        Insert: {
          clarity_score: number
          corrected_text: string
          created_at?: string
          explanations?: NonNullable<Json>
          grammar_score: number
          id?: string
          idempotency_key: string
          model_version: string
          natural_text: string
          original_text: string
          prompt: string
          rubric_version: string
          suggestions?: NonNullable<Json>
          user_id: string
          vocabulary_score: number
        }
        Update: {
          clarity_score?: number
          corrected_text?: string
          created_at?: string
          explanations?: NonNullable<Json>
          grammar_score?: number
          id?: string
          idempotency_key?: string
          model_version?: string
          natural_text?: string
          original_text?: string
          prompt?: string
          rubric_version?: string
          suggestions?: NonNullable<Json>
          user_id?: string
          vocabulary_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "writing_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      current_skill_profile: {
        Row: {
          assessed_at: string | null
          assessment_session_id: string | null
          cefr_level: string | null
          confidence_score: number | null
          evidence_count: number | null
          rule_version: string | null
          score: number | null
          skill: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "assessment_skill_results_session_owner_fkey"
            columns: ["assessment_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assessment_sessions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "assessment_skill_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      orphan_quiz_results: {
        Row: {
          assessment_session_id: string | null
          assessment_session_status: string | null
          attempt_key: string | null
          created_at: string | null
          lesson_id: string | null
          orphan_reason: string | null
          quiz_result_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "quiz_results_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      unresolved_pedagogical_failures: {
        Row: {
          attempt_count: number | null
          created_at: string | null
          error_code: string | null
          failure_id: string | null
          idempotency_key: string | null
          last_error_message: string | null
          next_retry_at: string | null
          source_id: string | null
          source_type: string | null
          stage: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number | null
          created_at?: string | null
          error_code?: string | null
          failure_id?: string | null
          idempotency_key?: string | null
          last_error_message?: string | null
          next_retry_at?: string | null
          source_id?: string | null
          source_type?: string | null
          stage?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          attempt_count?: number | null
          created_at?: string | null
          error_code?: string | null
          failure_id?: string | null
          idempotency_key?: string | null
          last_error_message?: string | null
          next_retry_at?: string | null
          source_id?: string | null
          source_type?: string | null
          stage?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedagogical_dual_write_failures_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      award_english_adventure_completion_xp: {
        Args: { p_level: string; p_user_id: string }
        Returns: boolean
      }
      bump_landing_stat:
        | { Args: { p_event: string }; Returns: undefined }
        | { Args: { p_event: string; p_source?: string }; Returns: undefined }
      cefr_rank: { Args: { p_level: string }; Returns: number }
      claim_pedagogical_retries: {
        Args: { p_limit?: number; p_stale_seconds?: number; p_user_id: string }
        Returns: {
          attempt_count: number
          claimed_at: string
          id: string
          idempotency_key: string
          source_id: string
          source_type: string
        }[]
      }
      clear_listening_checkpoint: {
        Args: { p_operation_key: string; p_user_id: string }
        Returns: boolean
      }
      credit_study_day: { Args: { p_user_id: string }; Returns: undefined }
      get_listening_checkpoint: { Args: { p_user_id: string }; Returns: Json }
      has_active_entitlement: {
        Args: { _feature: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      league_week_xp: {
        Args: { p_user_id: string; p_week_start: string }
        Returns: number
      }
      load_premium_video_social_counts: {
        Args: { p_user_id: string; p_video_ids: string[] }
        Returns: {
          comments: number
          liked: boolean
          likes: number
          video_id: string
        }[]
      }
      persist_authoritative_legacy_activity: {
        Args: {
          p_activity_type: string
          p_duration_minutes: number
          p_operation_key: string
          p_result: Json
          p_score: number
          p_scores: Json
          p_source_id: string
          p_source_type: string
          p_title: string
          p_user_id: string
        }
        Returns: Json
      }
      persist_pedagogical_bundle: {
        Args: {
          p_evidence: Json
          p_idempotency_key: string
          p_results: Json
          p_rubric_version: string
          p_session_id: string
          p_source_id: string
          p_source_type: string
          p_user_id: string
        }
        Returns: Json
      }
      premium_campaign_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      record_claimed_pedagogical_failure: {
        Args: {
          p_claimed_at: string
          p_error_code: string
          p_error_message: string
          p_idempotency_key: string
          p_source_id: string
          p_source_type: string
          p_stage: string
          p_user_id: string
        }
        Returns: boolean
      }
      record_pedagogical_failure: {
        Args: {
          p_already_claimed?: boolean
          p_error_code: string
          p_error_message: string
          p_idempotency_key: string
          p_source_id: string
          p_source_type: string
          p_stage: string
          p_user_id: string
        }
        Returns: undefined
      }
      reserve_ai_usage: {
        Args: {
          p_daily_limit: number
          p_global_max_concurrent?: number
          p_max_concurrent: number
          p_min_interval_seconds: number
          p_model: string
          p_monthly_limit: number
          p_operation: string
          p_premium_daily_limit: number
          p_premium_monthly_limit: number
          p_request_hash: string
          p_user_id: string
        }
        Returns: {
          allowed: boolean
          event_id: string
          reason: string
          retry_after_seconds: number
        }[]
      }
      resolve_claimed_pedagogical_failure: {
        Args: {
          p_claimed_at: string
          p_idempotency_key: string
          p_user_id: string
        }
        Returns: boolean
      }
      save_english_adventure_checkpoint: {
        Args: {
          p_adventure_id: string
          p_choices: Json
          p_completed: boolean
          p_completed_activity_ids: string[]
          p_current_step: number
          p_decisions: Json
          p_expected_revision: number
          p_recovered: number
          p_restart?: boolean
          p_user_id: string
        }
        Returns: Json
      }
      save_focus_session_logs: {
        Args: { p_sessions: Json; p_user_id: string }
        Returns: number
      }
      save_focus_timer_state: {
        Args: { p_expected_revision: number; p_state: Json; p_user_id: string }
        Returns: Json
      }
      save_listening_checkpoint: {
        Args: {
          p_duration_minutes: number
          p_operation_key: string
          p_result: Json
          p_round: number
          p_track_id: string
          p_user_id: string
        }
        Returns: Json
      }
      weekly_league: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          is_me: boolean
          joined: boolean
          rank_position: number
          xp: number
        }[]
      }
      weekly_league_history: {
        Args: { p_weeks?: number }
        Returns: {
          members: number
          rank_position: number
          week_start: string
          xp: number
        }[]
      }
      weekly_league_xp_breakdown: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity: string
          occurred_at: string
          xp: number
        }[]
      }
      weekly_league_xp_entries: {
        Args: { p_user_id: string; p_week_start: string }
        Returns: {
          activity: string
          occurred_at: string
          xp: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
