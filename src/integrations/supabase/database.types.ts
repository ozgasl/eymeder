export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      activity_periods: {
        Row: {
          created_at: string
          ends_on: string
          id: string
          is_active: boolean
          name: string
          starts_on: string
        }
        Insert: {
          created_at?: string
          ends_on: string
          id?: string
          is_active?: boolean
          name: string
          starts_on: string
        }
        Update: {
          created_at?: string
          ends_on?: string
          id?: string
          is_active?: boolean
          name?: string
          starts_on?: string
        }
        Relationships: [

        ]
      }
      board_positions: {
        Row: {
          created_at: string
          id: string
          organ: string
          period_id: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organ: string
          period_id: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organ?: string
          period_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_positions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_positions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feed_tokens: {
        Row: {
          created_at: string
          id: string
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_feed_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_activities: {
        Row: {
          all_day: boolean
          committee_id: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          goal_id: string | null
          id: string
          kind: string
          location: string | null
          online_url: string | null
          period_id: string
          project_id: string | null
          published_event_id: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          all_day?: boolean
          committee_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          goal_id?: string | null
          id?: string
          kind?: string
          location?: string | null
          online_url?: string | null
          period_id: string
          project_id?: string | null
          published_event_id?: string | null
          starts_at: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          all_day?: boolean
          committee_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          goal_id?: string | null
          id?: string
          kind?: string
          location?: string | null
          online_url?: string | null
          period_id?: string
          project_id?: string | null
          published_event_id?: string | null
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_activities_published_event_id_fkey"
            columns: ["published_event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_activities_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "committee_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_activities_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_activities_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_activities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "committee_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          committee_id: string
          created_at: string
          diff: Json | null
          entity: string
          entity_id: string | null
          id: number
          period_id: string | null
          summary: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          committee_id: string
          created_at?: string
          diff?: Json | null
          entity: string
          entity_id?: string | null
          id?: number
          period_id?: string | null
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          committee_id?: string
          created_at?: string
          diff?: Json | null
          entity?: string
          entity_id?: string | null
          id?: number
          period_id?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_audit_log_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_audit_log_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_digest_runs: {
        Row: {
          emails_sent: number | null
          finished_at: string | null
          notifications_sent: number | null
          run_on: string
          started_at: string
        }
        Insert: {
          emails_sent?: number | null
          finished_at?: string | null
          notifications_sent?: number | null
          run_on: string
          started_at?: string
        }
        Update: {
          emails_sent?: number | null
          finished_at?: string | null
          notifications_sent?: number | null
          run_on?: string
          started_at?: string
        }
        Relationships: [

        ]
      }
      committee_email_prefs: {
        Row: {
          daily_digest: boolean
          instant_emails: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          daily_digest?: boolean
          instant_emails?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          daily_digest?: boolean
          instant_emails?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_email_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_goals: {
        Row: {
          activity_kind: string | null
          committee_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          period_id: string
          sort_order: number
          target_count: number
          title: string
          updated_at: string
          year_ends_on: string
          year_starts_on: string
        }
        Insert: {
          activity_kind?: string | null
          committee_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_id: string
          sort_order?: number
          target_count: number
          title: string
          updated_at?: string
          year_ends_on: string
          year_starts_on: string
        }
        Update: {
          activity_kind?: string | null
          committee_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          period_id?: string
          sort_order?: number
          target_count?: number
          title?: string
          updated_at?: string
          year_ends_on?: string
          year_starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_goals_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_goals_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_members: {
        Row: {
          added_by: string | null
          committee_id: string
          created_at: string
          id: string
          period_id: string
          role: string
          user_id: string
        }
        Insert: {
          added_by?: string | null
          committee_id: string
          created_at?: string
          id?: string
          period_id: string
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          committee_id?: string
          created_at?: string
          id?: string
          period_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_members_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_members_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_projects: {
        Row: {
          committee_id: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_on: string | null
          id: string
          owner_id: string | null
          period_id: string
          starts_on: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          committee_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string
          owner_id?: string | null
          period_id: string
          starts_on?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          committee_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_on?: string | null
          id?: string
          owner_id?: string | null
          period_id?: string
          starts_on?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_projects_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_projects_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_projects_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_task_assignees: {
        Row: {
          created_at: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "committee_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_task_assignees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_task_attachments: {
        Row: {
          committee_id: string
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          size_bytes: number
          storage_path: string
          task_id: string
          uploaded_by: string | null
        }
        Insert: {
          committee_id: string
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          size_bytes: number
          storage_path: string
          task_id: string
          uploaded_by?: string | null
        }
        Update: {
          committee_id?: string
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          size_bytes?: number
          storage_path?: string
          task_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "committee_task_attachments_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_task_attachments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "committee_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_task_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_task_comments: {
        Row: {
          author_id: string | null
          body: string
          committee_id: string
          created_at: string
          edited_at: string | null
          id: string
          task_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          committee_id: string
          created_at?: string
          edited_at?: string | null
          id?: string
          task_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          committee_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_task_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_task_comments_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "committee_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      committee_tasks: {
        Row: {
          committee_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_on: string | null
          id: string
          period_id: string
          priority: string
          project_id: string | null
          source_decision_id: string | null
          starts_on: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          committee_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_on?: string | null
          id?: string
          period_id: string
          priority?: string
          project_id?: string | null
          source_decision_id?: string | null
          starts_on?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          committee_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_on?: string | null
          id?: string
          period_id?: string
          priority?: string
          project_id?: string | null
          source_decision_id?: string | null
          starts_on?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "committee_tasks_committee_id_fkey"
            columns: ["committee_id"]
            isOneToOne: false
            referencedRelation: "committees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_tasks_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "activity_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "committee_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "committee_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      committees: {
        Row: {
          annual_goal: string | null
          color: string
          created_at: string
          duties: string[]
          id: string
          is_active: boolean
          is_board_committee: boolean
          name: string
          purpose: string | null
          slug: string
          sort_order: number
          special_project: string | null
          updated_at: string
          whatsapp_link: string | null
        }
        Insert: {
          annual_goal?: string | null
          color?: string
          created_at?: string
          duties?: string[]
          id?: string
          is_active?: boolean
          is_board_committee?: boolean
          name: string
          purpose?: string | null
          slug: string
          sort_order?: number
          special_project?: string | null
          updated_at?: string
          whatsapp_link?: string | null
        }
        Update: {
          annual_goal?: string | null
          color?: string
          created_at?: string
          duties?: string[]
          id?: string
          is_active?: boolean
          is_board_committee?: boolean
          name?: string
          purpose?: string | null
          slug?: string
          sort_order?: number
          special_project?: string | null
          updated_at?: string
          whatsapp_link?: string | null
        }
        Relationships: [

        ]
      }
      activity_points: {
        Row: {
          action_type: string
          created_at: string | null
          description: string | null
          id: string
          points: number
          user_id: string
        }
        Insert: {
          action_type: string
          created_at?: string | null
          description?: string | null
          id?: string
          points?: number
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string | null
          description?: string | null
          id?: string
          points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_points_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          badge_name: string
          badge_type: string
          earned_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          badge_name: string
          badge_type: string
          earned_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge_name?: string
          badge_type?: string
          earned_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_code_redemptions: {
        Row: {
          brand_code_id: string
          code_used: string | null
          created_at: string | null
          id: string
          note: string | null
          redeemed_at: string
          redeemed_by: string | null
          usage_id: string | null
          user_id: string
        }
        Insert: {
          brand_code_id: string
          code_used?: string | null
          created_at?: string | null
          id?: string
          note?: string | null
          redeemed_at?: string
          redeemed_by?: string | null
          usage_id?: string | null
          user_id: string
        }
        Update: {
          brand_code_id?: string
          code_used?: string | null
          created_at?: string | null
          id?: string
          note?: string | null
          redeemed_at?: string
          redeemed_by?: string | null
          usage_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_code_redemptions_brand_code_id_fkey"
            columns: ["brand_code_id"]
            isOneToOne: false
            referencedRelation: "brand_discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_code_redemptions_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_code_redemptions_usage_id_fkey"
            columns: ["usage_id"]
            isOneToOne: false
            referencedRelation: "brand_code_usages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_code_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_code_usages: {
        Row: {
          brand_code_id: string
          created_at: string | null
          expires_at: string | null
          first_viewed_at: string | null
          id: string
          issued_at: string | null
          member_code: string | null
          redeem_note: string | null
          redeemed_at: string | null
          redeemed_by: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          brand_code_id: string
          created_at?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          id?: string
          issued_at?: string | null
          member_code?: string | null
          redeem_note?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          brand_code_id?: string
          created_at?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          id?: string
          issued_at?: string | null
          member_code?: string | null
          redeem_note?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_code_usages_brand_code_id_fkey"
            columns: ["brand_code_id"]
            isOneToOne: false
            referencedRelation: "brand_discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_code_usages_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_code_usages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_discount_codes: {
        Row: {
          brand_id: string
          code: string
          created_at: string | null
          discount_info: string | null
          id: string
          is_active: boolean
          is_single_use: boolean
          label: string | null
          max_redemptions: number | null
          source: string
          updated_at: string | null
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          brand_id: string
          code: string
          created_at?: string | null
          discount_info?: string | null
          id?: string
          is_active?: boolean
          is_single_use?: boolean
          label?: string | null
          max_redemptions?: number | null
          source?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          brand_id?: string
          code?: string
          created_at?: string | null
          discount_info?: string | null
          id?: string
          is_active?: boolean
          is_single_use?: boolean
          label?: string | null
          max_redemptions?: number | null
          source?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_discount_codes_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          address: string | null
          category: string | null
          connected_member_id: string | null
          created_at: string | null
          description: string | null
          discount_info: string
          display_order: number | null
          id: string
          instagram_url: string | null
          is_active: boolean | null
          logo_url: string | null
          maps_url: string | null
          name: string
          twitter_url: string | null
          updated_at: string | null
          website_url: string | null
        }
        Insert: {
          address?: string | null
          category?: string | null
          connected_member_id?: string | null
          created_at?: string | null
          description?: string | null
          discount_info: string
          display_order?: number | null
          id?: string
          instagram_url?: string | null
          is_active?: boolean | null
          logo_url?: string | null
          maps_url?: string | null
          name: string
          twitter_url?: string | null
          updated_at?: string | null
          website_url?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          connected_member_id?: string | null
          created_at?: string | null
          description?: string | null
          discount_info?: string
          display_order?: number | null
          id?: string
          instagram_url?: string | null
          is_active?: boolean | null
          logo_url?: string | null
          maps_url?: string | null
          name?: string
          twitter_url?: string | null
          updated_at?: string | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brands_connected_member_id_fkey"
            columns: ["connected_member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          created_at: string | null
          id: string
          product_id: string
          quantity: number
          updated_at: string | null
          user_id: string
          graduation_year: number | null
          variant_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          product_id: string
          quantity?: number
          updated_at?: string | null
          user_id: string
          graduation_year?: number | null
          variant_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          product_id?: string
          quantity?: number
          updated_at?: string | null
          user_id?: string
          graduation_year?: number | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      connections: {
        Row: {
          created_at: string | null
          id: string
          receiver_id: string
          requester_id: string
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          receiver_id: string
          requester_id: string
          status: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          receiver_id?: string
          requester_id?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "connections_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connections_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendees: {
        Row: {
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string | null
          event_id: string | null
          id: string
          status: string | null
          user_id: string | null
        }
        Insert: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          status?: string | null
          user_id?: string | null
        }
        Update: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          status?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_checked_in_by_fkey"
            columns: ["checked_in_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number | null
          created_at: string | null
          description: string | null
          event_date: string
          id: string
          image_url: string | null
          is_approved: boolean | null
          location: string | null
          online_url: string | null
          organizer_id: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          capacity?: number | null
          created_at?: string | null
          description?: string | null
          event_date: string
          id?: string
          image_url?: string | null
          is_approved?: boolean | null
          location?: string | null
          online_url?: string | null
          organizer_id?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          capacity?: number | null
          created_at?: string | null
          description?: string | null
          event_date?: string
          id?: string
          image_url?: string | null
          is_approved?: boolean | null
          location?: string | null
          online_url?: string | null
          organizer_id?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fonzip_token_cache: {
        Row: {
          access_token: string
          expires_at: string
          id: number
          updated_at: string | null
        }
        Insert: {
          access_token: string
          expires_at: string
          id?: number
          updated_at?: string | null
        }
        Update: {
          access_token?: string
          expires_at?: string
          id?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string | null
          role: string | null
          user_id: string
        }
        Insert: {
          group_id: string
          id?: string
          joined_at?: string | null
          role?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string | null
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_post_likes: {
        Row: {
          created_at: string | null
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "group_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_posts: {
        Row: {
          content: string
          created_at: string | null
          group_id: string
          id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          category: string | null
          category_detail: string | null
          cover_image: string | null
          created_at: string | null
          created_by: string
          description: string | null
          external_link: string | null
          id: string
          is_private: boolean | null
          name: string
        }
        Insert: {
          category?: string | null
          category_detail?: string | null
          cover_image?: string | null
          created_at?: string | null
          created_by: string
          description?: string | null
          external_link?: string | null
          id?: string
          is_private?: boolean | null
          name: string
        }
        Update: {
          category?: string | null
          category_detail?: string | null
          cover_image?: string | null
          created_at?: string | null
          created_by?: string
          description?: string | null
          external_link?: string | null
          id?: string
          is_private?: boolean | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_applications: {
        Row: {
          applicant_id: string
          applied_at: string | null
          cover_letter: string | null
          id: string
          job_id: string
          resume_url: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          applicant_id: string
          applied_at?: string | null
          cover_letter?: string | null
          id?: string
          job_id: string
          resume_url?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          applicant_id?: string
          applied_at?: string | null
          cover_letter?: string | null
          id?: string
          job_id?: string
          resume_url?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          application_deadline: string | null
          benefits: string | null
          company: string
          created_at: string | null
          description: string
          experience_level: string | null
          id: string
          is_active: boolean | null
          job_type: string | null
          location: string | null
          posted_by: string
          requirements: string | null
          salary_range: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          application_deadline?: string | null
          benefits?: string | null
          company: string
          created_at?: string | null
          description: string
          experience_level?: string | null
          id?: string
          is_active?: boolean | null
          job_type?: string | null
          location?: string | null
          posted_by: string
          requirements?: string | null
          salary_range?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          application_deadline?: string | null
          benefits?: string | null
          company?: string
          created_at?: string | null
          description?: string
          experience_level?: string | null
          id?: string
          is_active?: boolean | null
          job_type?: string | null
          location?: string | null
          posted_by?: string
          requirements?: string | null
          salary_range?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_referrals: {
        Row: {
          created_at: string | null
          id: string
          job_id: string
          message: string | null
          referee_email: string
          referee_name: string
          referrer_id: string
          status: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          job_id: string
          message?: string | null
          referee_email: string
          referee_name: string
          referrer_id: string
          status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          job_id?: string
          message?: string | null
          referee_email?: string
          referee_name?: string
          referrer_id?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_referrals_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_gallery: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          likes_count: number | null
          media_type: string
          media_url: string
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          user_id: string
          year: number | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          likes_count?: number | null
          media_type: string
          media_url: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          user_id: string
          year?: number | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          likes_count?: number | null
          media_type?: string
          media_url?: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_gallery_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_likes: {
        Row: {
          created_at: string | null
          id: string
          media_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          media_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          media_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_likes_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media_gallery"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_agenda_items: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          notes: string | null
          position: number
          title: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          notes?: string | null
          position?: number
          title: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_agenda_items_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "committee_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_attendees: {
        Row: {
          activity_id: string
          attendance: string
          created_at: string
          user_id: string
        }
        Insert: {
          activity_id: string
          attendance?: string
          created_at?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          attendance?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_attendees_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "committee_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_decisions: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          position: number
          task_id: string | null
          text: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          position?: number
          task_id?: string | null
          text: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          position?: number
          task_id?: string | null
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_decisions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "committee_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_decisions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "committee_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_minutes: {
        Row: {
          activity_id: string
          body: string
          published_at: string | null
          published_by: string | null
          updated_at: string
        }
        Insert: {
          activity_id: string
          body?: string
          published_at?: string | null
          published_by?: string | null
          updated_at?: string
        }
        Update: {
          activity_id?: string
          body?: string
          published_at?: string | null
          published_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_minutes_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: true
            referencedRelation: "committee_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_minutes_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mentorship_requests: {
        Row: {
          created_at: string | null
          id: string
          mentee_id: string
          mentor_id: string
          message: string
          status: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          mentee_id: string
          mentor_id: string
          message: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          mentee_id?: string
          mentor_id?: string
          message?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentorship_requests_mentee_id_fkey"
            columns: ["mentee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentorship_requests_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string | null
          id: string
          read: boolean | null
          receiver_id: string
          sender_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          read?: boolean | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          read?: boolean | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      news: {
        Row: {
          author_id: string
          content: string
          cover_image_url: string | null
          created_at: string | null
          id: string
          published: boolean | null
          title: string
          updated_at: string | null
          views_count: number | null
        }
        Insert: {
          author_id: string
          content: string
          cover_image_url?: string | null
          created_at?: string | null
          id?: string
          published?: boolean | null
          title: string
          updated_at?: string | null
          views_count?: number | null
        }
        Update: {
          author_id?: string
          content?: string
          cover_image_url?: string | null
          created_at?: string | null
          id?: string
          published?: boolean | null
          title?: string
          updated_at?: string | null
          views_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "news_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string | null
          id: string
          is_read: boolean | null
          link: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string | null
          id: string
          order_id: string
          product_id: string
          quantity: number
          total_price: number
          unit_price: number
          graduation_year: number | null
          size: string | null
          variant_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          order_id: string
          product_id: string
          quantity: number
          total_price: number
          unit_price: number
          graduation_year?: number | null
          size?: string | null
          variant_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          order_id?: string
          product_id?: string
          quantity?: number
          total_price?: number
          unit_price?: number
          graduation_year?: number | null
          size?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string | null
          id: string
          iyzico_conversation_id: string | null
          iyzico_payment_id: string | null
          notes: string | null
          order_number: string
          payment_method: string
          payment_proof_url: string | null
          payment_status: string
          shipping_address: string
          shipping_city: string
          shipping_phone: string
          shipping_zip: string | null
          status: string
          total_amount: number
          updated_at: string | null
          user_id: string
          paid_at: string | null
          payment_provider: string | null
          payment_reference: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          iyzico_conversation_id?: string | null
          iyzico_payment_id?: string | null
          notes?: string | null
          order_number: string
          payment_method: string
          payment_proof_url?: string | null
          payment_status?: string
          shipping_address: string
          shipping_city: string
          shipping_phone: string
          shipping_zip?: string | null
          status?: string
          total_amount: number
          updated_at?: string | null
          user_id: string
          paid_at?: string | null
          payment_provider?: string | null
          payment_reference?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          iyzico_conversation_id?: string | null
          iyzico_payment_id?: string | null
          notes?: string | null
          order_number?: string
          payment_method?: string
          payment_proof_url?: string | null
          payment_status?: string
          shipping_address?: string
          shipping_city?: string
          shipping_phone?: string
          shipping_zip?: string | null
          status?: string
          total_amount?: number
          updated_at?: string | null
          user_id?: string
          paid_at?: string | null
          payment_provider?: string | null
          payment_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed: boolean
          created_at: string | null
          email: string
          expires_at: string
          id: string
          purpose: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed?: boolean
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          purpose: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed?: boolean
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          purpose?: string
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          created_at: string | null
          event_type: string
          id: string
          order_id: string | null
          payload: Json | null
          provider: string
          provider_event_id: string
        }
        Insert: {
          created_at?: string | null
          event_type: string
          id?: string
          order_id?: string | null
          payload?: Json | null
          provider: string
          provider_event_id: string
        }
        Update: {
          created_at?: string | null
          event_type?: string
          id?: string
          order_id?: string | null
          payload?: Json | null
          provider?: string
          provider_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_links: {
        Row: {
          amount: number
          created_at: string | null
          created_by: string | null
          description: string | null
          expires_at: string | null
          id: string
          is_used: boolean | null
          link_code: string
          order_id: string | null
          used_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          is_used?: boolean | null
          link_code: string
          order_id?: string | null
          used_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          is_used?: boolean | null
          link_code?: string
          order_id?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_links_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          content: string
          created_at: string | null
          id: string
          post_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          post_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          post_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string | null
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          content: string
          created_at: string | null
          id: string
          is_pinned: boolean | null
          post_type: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          is_pinned?: boolean | null
          post_type?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          is_pinned?: boolean | null
          post_type?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          created_at: string | null
          id: string
          product_id: string
          size: string
          stock_quantity: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          product_id: string
          size: string
          stock_quantity?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          product_id?: string
          size?: string
          stock_quantity?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          featured: boolean | null
          id: string
          image_url: string | null
          images: string[] | null
          is_active: boolean | null
          name: string
          price: number
          sku: string | null
          stock_quantity: number
          updated_at: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          featured?: boolean | null
          id?: string
          image_url?: string | null
          images?: string[] | null
          is_active?: boolean | null
          name: string
          price: number
          sku?: string | null
          stock_quantity?: number
          updated_at?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          featured?: boolean | null
          id?: string
          image_url?: string | null
          images?: string[] | null
          is_active?: boolean | null
          name?: string
          price?: number
          sku?: string | null
          stock_quantity?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          city: string | null
          company: string | null
          country: string | null
          created_at: string | null
          department: string | null
          email: string | null
          facebook_url: string | null
          fonzip_checked_at: string | null
          fonzip_membership_status: string | null
          fonzip_tags: string | null
          full_name: string | null
          graduation_year: number | null
          high_school_graduation_year: number | null
          id: string
          instagram_url: string | null
          is_mentor: boolean | null
          kvkk_accepted_at: string | null
          kvkk_policy_version: string | null
          show_email: boolean
          show_phone: boolean
          linkedin_url: string | null
          membership_tier: string
          mentor_bio: string | null
          mentorship_areas: string[] | null
          phone: string | null
          profession: string | null
          profession_group: string | null
          school_number: string | null
          twitter_url: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string | null
          department?: string | null
          email?: string | null
          facebook_url?: string | null
          fonzip_checked_at?: string | null
          fonzip_membership_status?: string | null
          fonzip_tags?: string | null
          full_name?: string | null
          graduation_year?: number | null
          high_school_graduation_year?: number | null
          id: string
          instagram_url?: string | null
          is_mentor?: boolean | null
          kvkk_accepted_at?: string | null
          kvkk_policy_version?: string | null
          show_email?: boolean
          show_phone?: boolean
          linkedin_url?: string | null
          membership_tier?: string
          mentor_bio?: string | null
          mentorship_areas?: string[] | null
          phone?: string | null
          profession?: string | null
          profession_group?: string | null
          school_number?: string | null
          twitter_url?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          created_at?: string | null
          department?: string | null
          email?: string | null
          facebook_url?: string | null
          fonzip_checked_at?: string | null
          fonzip_membership_status?: string | null
          fonzip_tags?: string | null
          full_name?: string | null
          graduation_year?: number | null
          high_school_graduation_year?: number | null
          id?: string
          instagram_url?: string | null
          is_mentor?: boolean | null
          kvkk_accepted_at?: string | null
          kvkk_policy_version?: string | null
          show_email?: boolean
          show_phone?: boolean
          linkedin_url?: string | null
          membership_tier?: string
          mentor_bio?: string | null
          mentorship_areas?: string[] | null
          phone?: string | null
          profession?: string | null
          profession_group?: string | null
          school_number?: string | null
          twitter_url?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      roles: {
        Row: {
          created_at: string | null
          id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_universities: {
        Row: {
          created_at: string | null
          department: string | null
          graduation_year: number | null
          id: string
          profile_id: string
          sort_order: number
          status: string | null
          university: string
        }
        Insert: {
          created_at?: string | null
          department?: string | null
          graduation_year?: number | null
          id?: string
          profile_id: string
          sort_order?: number
          status?: string | null
          university: string
        }
        Update: {
          created_at?: string | null
          department?: string | null
          graduation_year?: number | null
          id?: string
          profile_id?: string
          sort_order?: number
          status?: string | null
          university?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_universities_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          achievement: string | null
          approved: boolean | null
          created_at: string | null
          current_position: string | null
          featured: boolean | null
          id: string
          quote: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          achievement?: string | null
          approved?: boolean | null
          created_at?: string | null
          current_position?: string | null
          featured?: boolean | null
          id?: string
          quote: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          achievement?: string | null
          approved?: boolean | null
          created_at?: string | null
          current_position?: string | null
          featured?: boolean | null
          id?: string
          quote?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_qr_codes: {
        Row: {
          created_at: string | null
          id: string
          qr_code: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          qr_code: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          qr_code?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_qr_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      member_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          city: string | null
          company: string | null
          country: string | null
          created_at: string | null
          department: string | null
          email: string | null
          facebook_url: string | null
          fonzip_checked_at: string | null
          fonzip_membership_status: string | null
          fonzip_tags: string | null
          full_name: string | null
          graduation_year: number | null
          high_school_graduation_year: number | null
          id: string | null
          instagram_url: string | null
          is_mentor: boolean | null
          linkedin_url: string | null
          membership_tier: string | null
          mentor_bio: string | null
          mentorship_areas: string[] | null
          phone: string | null
          profession: string | null
          profession_group: string | null
          school_number: string | null
          twitter_url: string | null
          updated_at: string | null
        }
        Relationships: []
      }
      member_profile_universities: {
        Row: {
          created_at: string | null
          department: string | null
          graduation_year: number | null
          id: string | null
          profile_id: string | null
          sort_order: number | null
          status: string | null
          university: string | null
        }
        Relationships: []
      }
      brand_connected_members: {
        Row: {
          full_name: string | null
          id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      active_period_id: { Args: never; Returns: string }
      can_manage_event_checkin: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: boolean
      }
      can_view_all_committees: {
        Args: { check_user_id: string }
        Returns: boolean
      }
      can_view_committee: {
        Args: { check_committee_id: string; check_user_id: string }
        Returns: boolean
      }
      check_in_event_attendee: {
        Args: {
          p_attendee_user_id?: string | null
          p_event_id: string
          p_qr_token?: string | null
          p_undo?: boolean
        }
        Returns: Json
      }
      decrement_media_likes: { Args: { media_id: string }; Returns: undefined }
      generate_order_number: { Args: never; Returns: string }
      get_home_stats: {
        Args: never
        Returns: {
          cohort_year: number | null
          cohort_count: number | null
          profession_group: string | null
          profession_group_count: number | null
          new_this_week_count: number
        }[]
      }
      get_home_stats_v2: {
        Args: never
        Returns: {
          cohort_year: number | null
          cohort_count: number | null
          profession_group: string | null
          profession_group_count: number | null
          new_this_week_count: number
          university: string | null
          university_count: number | null
          city: string | null
          city_count: number | null
          country: string | null
          country_count: number | null
        }[]
      }
      get_home_highlights: {
        Args: never
        Returns: {
          new_products: number
          upcoming_events: number
          new_jobs: number
          new_media: number
          new_news: number
          new_testimonials: number
          new_groups: number
          mentor_count: number
          new_brands: number
        }[]
      }
      increment_media_likes: { Args: { media_id: string }; Returns: undefined }
      is_committee_chair: {
        Args: { check_committee_id: string; check_user_id: string }
        Returns: boolean
      }
      is_committee_member: {
        Args: { check_committee_id: string; check_user_id: string }
        Returns: boolean
      }
      my_committee_access: { Args: never; Returns: Json }
      otp_verify: {
        Args: { p_code_hash: string; p_email: string; p_purpose: string }
        Returns: string
      }
      rate_limit_hit: {
        Args: { p_bucket: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      revoke_user_sessions: { Args: { p_user_id: string }; Returns: undefined }
      set_committee_chair: {
        Args: { p_actor_id: string; p_committee_id: string; p_user_id: string | null }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

