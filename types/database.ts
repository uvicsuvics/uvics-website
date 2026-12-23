export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      achievement_certificates: {
        Row: {
          achievement_id: string;
          certificate_file: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          achievement_id: string;
          certificate_file: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          achievement_id?: string;
          certificate_file?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "achievement_certificates_achievement_id_fkey";
            columns: ["achievement_id"];
            isOneToOne: true;
            referencedRelation: "achievements";
            referencedColumns: ["id"];
          },
        ];
      };
      achievement_members: {
        Row: {
          achievement_id: string;
          created_at: string;
          id: string;
          member_id: string | null;
          member_name: string | null;
          role: string | null;
        };
        Insert: {
          achievement_id: string;
          created_at?: string;
          id?: string;
          member_id?: string | null;
          member_name?: string | null;
          role?: string | null;
        };
        Update: {
          achievement_id?: string;
          created_at?: string;
          id?: string;
          member_id?: string | null;
          member_name?: string | null;
          role?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "achievement_members_achievement_id_fkey";
            columns: ["achievement_id"];
            isOneToOne: false;
            referencedRelation: "achievements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "achievement_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
        ];
      };
      achievements: {
        Row: {
          achievement_date: string;
          category: string | null;
          competition_name: string;
          cover_image: string | null;
          created_at: string;
          description: string;
          featured: boolean;
          id: string;
          level: Database["public"]["Enums"]["content_level"] | null;
          organizer: string | null;
          project_id: string | null;
          publication_status: Database["public"]["Enums"]["content_status"];
          ranking: string;
          slug: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          achievement_date: string;
          category?: string | null;
          competition_name: string;
          cover_image?: string | null;
          created_at?: string;
          description?: string;
          featured?: boolean;
          id?: string;
          level?: Database["public"]["Enums"]["content_level"] | null;
          organizer?: string | null;
          project_id?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          ranking: string;
          slug: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          achievement_date?: string;
          category?: string | null;
          competition_name?: string;
          cover_image?: string | null;
          created_at?: string;
          description?: string;
          featured?: boolean;
          id?: string;
          level?: Database["public"]["Enums"]["content_level"] | null;
          organizer?: string | null;
          project_id?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          ranking?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "achievements_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      admins: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          last_login_at: string | null;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id: string;
          is_active?: boolean;
          last_login_at?: string | null;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          last_login_at?: string | null;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          new_values: Json;
          old_values: Json;
          session_id: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          new_values?: Json;
          old_values?: Json;
          session_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          new_values?: Json;
          old_values?: Json;
          session_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "admins";
            referencedColumns: ["id"];
          },
        ];
      };
      competitions: {
        Row: {
          category: string | null;
          competition_date: string | null;
          created_at: string;
          description: string;
          eligibility: string | null;
          featured: boolean;
          guidebook_url: string | null;
          id: string;
          level: Database["public"]["Enums"]["content_level"] | null;
          organizer: string;
          poster: string | null;
          publication_status: Database["public"]["Enums"]["content_status"];
          registration_deadline: string | null;
          registration_url: string | null;
          slug: string;
          status: Database["public"]["Enums"]["competition_status"];
          team_size: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string | null;
          competition_date?: string | null;
          created_at?: string;
          description?: string;
          eligibility?: string | null;
          featured?: boolean;
          guidebook_url?: string | null;
          id?: string;
          level?: Database["public"]["Enums"]["content_level"] | null;
          organizer: string;
          poster?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          registration_deadline?: string | null;
          registration_url?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["competition_status"];
          team_size?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          competition_date?: string | null;
          created_at?: string;
          description?: string;
          eligibility?: string | null;
          featured?: boolean;
          guidebook_url?: string | null;
          id?: string;
          level?: Database["public"]["Enums"]["content_level"] | null;
          organizer?: string;
          poster?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          registration_deadline?: string | null;
          registration_url?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["competition_status"];
          team_size?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          display_order: number;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          created_at: string;
          description: string;
          end_at: string | null;
          featured: boolean;
          id: string;
          location: string | null;
          poster: string | null;
          publication_status: Database["public"]["Enums"]["content_status"];
          registration_url: string | null;
          slug: string;
          start_at: string;
          status: Database["public"]["Enums"]["event_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          end_at?: string | null;
          featured?: boolean;
          id?: string;
          location?: string | null;
          poster?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          registration_url?: string | null;
          slug: string;
          start_at: string;
          status?: Database["public"]["Enums"]["event_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          end_at?: string | null;
          featured?: boolean;
          id?: string;
          location?: string | null;
          poster?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          registration_url?: string | null;
          slug?: string;
          start_at?: string;
          status?: Database["public"]["Enums"]["event_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      members: {
        Row: {
          batch: number | null;
          bio: string | null;
          created_at: string;
          deleted_at: string | null;
          email: string | null;
          faculty: string | null;
          full_name: string;
          github_url: string | null;
          graduated_at: string | null;
          id: string;
          instagram_url: string | null;
          joined_at: string | null;
          linkedin_url: string | null;
          nim: string | null;
          phone: string | null;
          photo: string | null;
          public_profile: boolean;
          status: string;
          study_program: string | null;
          updated_at: string;
        };
        Insert: {
          batch?: number | null;
          bio?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          email?: string | null;
          faculty?: string | null;
          full_name: string;
          github_url?: string | null;
          graduated_at?: string | null;
          id?: string;
          instagram_url?: string | null;
          joined_at?: string | null;
          linkedin_url?: string | null;
          nim?: string | null;
          phone?: string | null;
          photo?: string | null;
          public_profile?: boolean;
          status?: string;
          study_program?: string | null;
          updated_at?: string;
        };
        Update: {
          batch?: number | null;
          bio?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          email?: string | null;
          faculty?: string | null;
          full_name?: string;
          github_url?: string | null;
          graduated_at?: string | null;
          id?: string;
          instagram_url?: string | null;
          joined_at?: string | null;
          linkedin_url?: string | null;
          nim?: string | null;
          phone?: string | null;
          photo?: string | null;
          public_profile?: boolean;
          status?: string;
          study_program?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      membership_histories: {
        Row: {
          created_at: string;
          department_id: string | null;
          end_date: string | null;
          id: string;
          member_id: string;
          notes: string | null;
          organization_period_id: string;
          position_id: string;
          start_date: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          department_id?: string | null;
          end_date?: string | null;
          id?: string;
          member_id: string;
          notes?: string | null;
          organization_period_id: string;
          position_id: string;
          start_date?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          department_id?: string | null;
          end_date?: string | null;
          id?: string;
          member_id?: string;
          notes?: string | null;
          organization_period_id?: string;
          position_id?: string;
          start_date?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "membership_histories_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "membership_histories_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "membership_histories_organization_period_id_fkey";
            columns: ["organization_period_id"];
            isOneToOne: false;
            referencedRelation: "organization_periods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "membership_histories_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "positions";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_periods: {
        Row: {
          created_at: string;
          end_date: string;
          id: string;
          name: string;
          start_date: string;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          end_date: string;
          id?: string;
          name: string;
          start_date: string;
          status: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          id?: string;
          name?: string;
          start_date?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          meta_description: string | null;
          meta_title: string | null;
          published_at: string | null;
          slug: string;
          status: Database["public"]["Enums"]["content_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          content?: string;
          created_at?: string;
          id?: string;
          meta_description?: string | null;
          meta_title?: string | null;
          published_at?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["content_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          meta_description?: string | null;
          meta_title?: string | null;
          published_at?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["content_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      positions: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          display_order: number;
          id: string;
          level: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          level: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          display_order?: number;
          id?: string;
          level?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      posts: {
        Row: {
          author: string | null;
          category: string | null;
          content: string;
          created_at: string;
          excerpt: string;
          id: string;
          published_at: string | null;
          slug: string;
          status: Database["public"]["Enums"]["content_status"];
          thumbnail: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          author?: string | null;
          category?: string | null;
          content?: string;
          created_at?: string;
          excerpt?: string;
          id?: string;
          published_at?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["content_status"];
          thumbnail?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          author?: string | null;
          category?: string | null;
          content?: string;
          created_at?: string;
          excerpt?: string;
          id?: string;
          published_at?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["content_status"];
          thumbnail?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      programs: {
        Row: {
          created_at: string;
          department_id: string | null;
          description: string;
          display_order: number;
          id: string;
          image: string | null;
          name: string;
          short_description: string | null;
          slug: string;
          status: Database["public"]["Enums"]["content_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          department_id?: string | null;
          description?: string;
          display_order?: number;
          id?: string;
          image?: string | null;
          name: string;
          short_description?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          department_id?: string | null;
          description?: string;
          display_order?: number;
          id?: string;
          image?: string | null;
          name?: string;
          short_description?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "programs_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      project_members: {
        Row: {
          created_at: string;
          id: string;
          member_id: string | null;
          member_name: string | null;
          project_id: string;
          role: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          member_id?: string | null;
          member_name?: string | null;
          project_id: string;
          role?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          member_id?: string | null;
          member_name?: string | null;
          project_id?: string;
          role?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          category: string | null;
          cover_image: string | null;
          created_at: string;
          description: string;
          end_date: string | null;
          featured: boolean;
          id: string;
          project_url: string | null;
          publication_status: Database["public"]["Enums"]["content_status"];
          repository_url: string | null;
          slug: string;
          start_date: string | null;
          status: Database["public"]["Enums"]["project_status"];
          summary: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string | null;
          cover_image?: string | null;
          created_at?: string;
          description?: string;
          end_date?: string | null;
          featured?: boolean;
          id?: string;
          project_url?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          repository_url?: string | null;
          slug: string;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["project_status"];
          summary: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          cover_image?: string | null;
          created_at?: string;
          description?: string;
          end_date?: string | null;
          featured?: boolean;
          id?: string;
          project_url?: string | null;
          publication_status?: Database["public"]["Enums"]["content_status"];
          repository_url?: string | null;
          slug?: string;
          start_date?: string | null;
          status?: Database["public"]["Enums"]["project_status"];
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      registrations: {
        Row: {
          accepted_at: string | null;
          admin_notes: string | null;
          batch: number;
          consent_at: string | null;
          converted_member_id: string | null;
          created_at: string;
          email: string;
          experience: string | null;
          faculty: string;
          full_name: string;
          id: string;
          motivation: string | null;
          nim: string;
          phone: string;
          photo: string | null;
          portfolio_url: string | null;
          preferred_department_id: string | null;
          rejected_at: string | null;
          skills: string | null;
          status: string;
          study_program: string;
          submitted_at: string;
          updated_at: string;
        };
        Insert: {
          accepted_at?: string | null;
          admin_notes?: string | null;
          batch: number;
          consent_at?: string | null;
          converted_member_id?: string | null;
          created_at?: string;
          email: string;
          experience?: string | null;
          faculty: string;
          full_name: string;
          id?: string;
          motivation?: string | null;
          nim: string;
          phone: string;
          photo?: string | null;
          portfolio_url?: string | null;
          preferred_department_id?: string | null;
          rejected_at?: string | null;
          skills?: string | null;
          status?: string;
          study_program: string;
          submitted_at?: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          admin_notes?: string | null;
          batch?: number;
          consent_at?: string | null;
          converted_member_id?: string | null;
          created_at?: string;
          email?: string;
          experience?: string | null;
          faculty?: string;
          full_name?: string;
          id?: string;
          motivation?: string | null;
          nim?: string;
          phone?: string;
          photo?: string | null;
          portfolio_url?: string | null;
          preferred_department_id?: string | null;
          rejected_at?: string | null;
          skills?: string | null;
          status?: string;
          study_program?: string;
          submitted_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "registrations_converted_member_id_fkey";
            columns: ["converted_member_id"];
            isOneToOne: true;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "registrations_preferred_department_id_fkey";
            columns: ["preferred_department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      website_settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "website_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "admins";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      admin_achievement_members: {
        Row: {
          achievement_id: string | null;
          created_at: string | null;
          id: string | null;
          member_id: string | null;
          member_name: string | null;
          role: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "achievement_members_achievement_id_fkey";
            columns: ["achievement_id"];
            isOneToOne: false;
            referencedRelation: "achievements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "achievement_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_project_members: {
        Row: {
          created_at: string | null;
          id: string | null;
          member_id: string | null;
          member_name: string | null;
          project_id: string | null;
          role: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      admin_activate_organization_period: {
        Args: { p_id: string };
        Returns: Json;
      };
      admin_assign_membership_history: {
        Args: { p_values: Json };
        Returns: Json;
      };
      admin_convert_registration_to_member: {
        Args: {
          p_department_id?: string;
          p_organization_period_id: string;
          p_position_id: string;
          p_registration_id: string;
          p_start_date: string;
        };
        Returns: Json;
      };
      admin_create_department: { Args: { p_values: Json }; Returns: Json };
      admin_create_organization_period: {
        Args: { p_values: Json };
        Returns: Json;
      };
      admin_create_position: { Args: { p_values: Json }; Returns: Json };
      admin_delete_department: { Args: { p_id: string }; Returns: Json };
      admin_delete_organization_period: {
        Args: { p_id: string };
        Returns: Json;
      };
      admin_delete_position: { Args: { p_id: string }; Returns: Json };
      admin_end_membership_history: {
        Args: {
          p_end_date: string;
          p_id: string;
          p_notes?: string;
        };
        Returns: Json;
      };
      admin_end_organization_period: {
        Args: { p_id: string };
        Returns: Json;
      };
      admin_review_registration: {
        Args: {
          p_admin_notes?: string;
          p_registration_id: string;
          p_status: string;
        };
        Returns: Json;
      };
      admin_soft_delete_member: {
        Args: {
          p_member_id: string;
        };
        Returns: Json;
      };
      admin_update_department: {
        Args: { p_changes: Json; p_id: string };
        Returns: Json;
      };
      admin_update_organization_period: {
        Args: { p_changes: Json; p_id: string };
        Returns: Json;
      };
      admin_update_position: {
        Args: { p_changes: Json; p_id: string };
        Returns: Json;
      };
      archive_achievement: { Args: { p_id: string }; Returns: Json };
      archive_competition: { Args: { p_id: string }; Returns: Json };
      archive_event: { Args: { p_id: string }; Returns: Json };
      archive_page: { Args: { p_id: string }; Returns: Json };
      archive_post: { Args: { p_id: string }; Returns: Json };
      archive_program: { Args: { p_id: string }; Returns: Json };
      archive_project: { Args: { p_id: string }; Returns: Json };
      begin_media_publication: {
        Args: {
          p_actor: string;
          p_intent: string;
          p_reference_id: string;
          p_reference_type: string;
          p_session: string;
        };
        Returns: Json;
      };
      complete_upload_intent: {
        Args: {
          p_actor: string;
          p_asset_id: string;
          p_bytes: number;
          p_format: string;
          p_height: number;
          p_intent: string;
          p_session: string;
          p_version: number;
          p_width: number;
        };
        Returns: Json;
      };
      consume_rate_limit: {
        Args: {
          p_namespace: string;
          p_operation: string;
          p_subject_hash: string;
        };
        Returns: Json;
      };
      create_achievement: {
        Args: {
          p_values: Json;
        };
        Returns: Json;
      };
      create_competition: {
        Args: {
          p_values: Json;
        };
        Returns: Json;
      };
      create_event: { Args: { p_values: Json }; Returns: Json };
      create_page: { Args: { p_values: Json }; Returns: Json };
      create_post: { Args: { p_values: Json }; Returns: Json };
      create_program: { Args: { p_values: Json }; Returns: Json };
      create_project: {
        Args: {
          p_values: Json;
        };
        Returns: Json;
      };
      create_upload_intent: {
        Args: {
          p_actor: string;
          p_category: string;
          p_kind: string;
          p_session: string;
        };
        Returns: Json;
      };
      delete_achievement: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      delete_competition: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      delete_project: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      fail_media_publication: {
        Args: { p_actor: string; p_intent: string; p_session: string };
        Returns: undefined;
      };
      finish_media_publication: {
        Args: {
          p_actor: string;
          p_asset_id: string;
          p_intent: string;
          p_session: string;
          p_version: number;
        };
        Returns: Json;
      };
      get_admin_achievement: {
        Args: {
          p_id: string;
        };
        Returns: Json;
      };
      get_admin_project: {
        Args: {
          p_id: string;
        };
        Returns: Json;
      };
      has_active_admin_session: { Args: never; Returns: boolean };
      publish_achievement: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      publish_competition: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      publish_event: { Args: { p_id: string }; Returns: Json };
      publish_page: { Args: { p_id: string }; Returns: undefined };
      publish_post: { Args: { p_id: string }; Returns: Json };
      publish_program: { Args: { p_id: string }; Returns: undefined };
      publish_project: {
        Args: {
          p_id: string;
        };
        Returns: undefined;
      };
      read_admin_programs: { Args: { p_id?: string }; Returns: Json };
      read_public_achievement_projects: { Args: never; Returns: Json };
      read_public_organization: { Args: never; Returns: Json };
      read_public_organization_structure: {
        Args: { p_period_id: string };
        Returns: Json;
      };
      read_public_program_departments: { Args: never; Returns: Json };
      read_public_settings: { Args: never; Returns: Json };
      read_upload_intent: {
        Args: { p_actor: string; p_intent: string; p_session: string };
        Returns: Json;
      };
      record_admin_login: { Args: never; Returns: undefined };
      reject_upload_intent: {
        Args: { p_actor: string; p_intent: string; p_session: string };
        Returns: undefined;
      };
      submit_registration: {
        Args: {
          p_batch: number;
          p_email: string;
          p_experience?: string;
          p_faculty: string;
          p_full_name: string;
          p_motivation?: string;
          p_nim: string;
          p_phone: string;
          p_portfolio_url?: string;
          p_preferred_department_id?: string;
          p_skills?: string;
          p_study_program: string;
        };
        Returns: string;
      };
      update_achievement: {
        Args: {
          p_changes: Json;
          p_id: string;
        };
        Returns: Json;
      };
      update_competition: {
        Args: {
          p_changes: Json;
          p_id: string;
        };
        Returns: Json;
      };
      update_event: { Args: { p_changes: Json; p_id: string }; Returns: Json };
      update_page: { Args: { p_changes: Json; p_id: string }; Returns: Json };
      update_post: { Args: { p_changes: Json; p_id: string }; Returns: Json };
      update_program: { Args: { p_changes: Json; p_id: string }; Returns: Json };
      update_project: {
        Args: {
          p_changes: Json;
          p_id: string;
        };
        Returns: Json;
      };
      update_website_settings: { Args: { p_values: Json }; Returns: Json };
    };
    Enums: {
      competition_status:
        "UPCOMING" | "OPEN" | "CLOSED" | "ONGOING" | "FINISHED";
      content_level: "INTERNAL" | "REGIONAL" | "NASIONAL" | "INTERNASIONAL";
      content_status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
      event_status: "UPCOMING" | "ONGOING" | "FINISHED" | "CANCELLED";
      project_status: "PLANNED" | "ONGOING" | "COMPLETED" | "ARCHIVED";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      competition_status: ["UPCOMING", "OPEN", "CLOSED", "ONGOING", "FINISHED"],
      content_level: ["INTERNAL", "REGIONAL", "NASIONAL", "INTERNASIONAL"],
      content_status: ["DRAFT", "PUBLISHED", "ARCHIVED"],
      event_status: ["UPCOMING", "ONGOING", "FINISHED", "CANCELLED"],
      project_status: ["PLANNED", "ONGOING", "COMPLETED", "ARCHIVED"],
    },
  },
} as const;
