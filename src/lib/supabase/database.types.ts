// Types de la base, au format de `supabase gen types typescript`.
// À régénérer après chaque migration : npm run db:types

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type WorkoutCategory = "muscu" | "cardio";
type CardioType = "course" | "padel" | "foot" | "velo" | "natation" | "marche" | "randonnee" | "autre";
type WorkoutSource = "manuel" | "claude" | "strava";
type FriendshipStatus = "en_attente" | "acceptee";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          username: string | null;
          height_cm: number | null;
          weight_kg: number | null;
          weekly_goal: number;
          equipment: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          username?: string | null;
          height_cm?: number | null;
          weight_kg?: number | null;
          weekly_goal?: number;
          equipment?: Json | null;
        };
        Update: {
          display_name?: string;
          username?: string | null;
          height_cm?: number | null;
          weight_kg?: number | null;
          weekly_goal?: number;
          equipment?: Json | null;
        };
        Relationships: [];
      };
      workouts: {
        Row: {
          id: string;
          user_id: string;
          category: WorkoutCategory;
          cardio_type: CardioType | null;
          title: string;
          performed_at: string;
          duration_min: number | null;
          distance_km: number | null;
          elevation_m: number | null;
          avg_hr: number | null;
          rpe: number | null;
          notes: string;
          source: WorkoutSource;
          external_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workouts"]["Row"]> & { category: WorkoutCategory };
        Update: Partial<Database["public"]["Tables"]["workouts"]["Row"]>;
        Relationships: [];
      };
      workout_exercises: {
        Row: {
          id: string;
          workout_id: string;
          user_id: string;
          position: number;
          name: string;
          notes: string;
          load_type: "barre" | "halteres" | "pdc" | "temps" | "autre" | null;
        };
        Insert: {
          workout_id: string;
          position: number;
          name: string;
          notes?: string;
          load_type?: "barre" | "halteres" | "pdc" | "temps" | "autre" | null;
          user_id?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_exercises"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "workout_exercises_workout_id_fkey";
            columns: ["workout_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id"];
          },
        ];
      };
      exercise_sets: {
        Row: {
          id: string;
          exercise_id: string;
          user_id: string;
          position: number;
          reps: number;
          weight_kg: number | null;
          rpe: number | null;
        };
        Insert: {
          exercise_id: string;
          position: number;
          reps: number;
          weight_kg?: number | null;
          rpe?: number | null;
          user_id?: string;
        };
        Update: Partial<Database["public"]["Tables"]["exercise_sets"]["Row"]>;
        Relationships: [
          {
            foreignKeyName: "exercise_sets_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "workout_exercises";
            referencedColumns: ["id"];
          },
        ];
      };
      planned_workouts: {
        Row: {
          id: string;
          user_id: string;
          category: WorkoutCategory;
          cardio_type: CardioType | null;
          title: string;
          planned_for: string;
          duration_min: number | null;
          distance_km: number | null;
          notes: string;
          exercises: Json;
          done_workout_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Omit<Database["public"]["Tables"]["planned_workouts"]["Row"], "category" | "planned_for">> & {
          category: WorkoutCategory;
          planned_for: string;
        };
        Update: Partial<Database["public"]["Tables"]["planned_workouts"]["Row"]>;
        Relationships: [];
      };
      friendships: {
        Row: {
          user_a: string;
          user_b: string;
          requested_by: string;
          status: FriendshipStatus;
          created_at: string;
          accepted_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      invites: {
        Row: { code: string; inviter: string; created_at: string; expires_at: string };
        Insert: { code?: string; inviter?: string; expires_at?: string };
        Update: never;
        Relationships: [];
      };
      kudos: {
        Row: { workout_id: string; user_id: string; created_at: string };
        Insert: { workout_id: string; user_id?: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "kudos_workout_id_fkey";
            columns: ["workout_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      save_workout: { Args: { payload: Json }; Returns: string };
      are_friends: { Args: { a: string; b: string }; Returns: boolean };
      accept_invite: { Args: { invite_code: string }; Returns: string };
      request_friend: { Args: { target_username: string }; Returns: FriendshipStatus };
      respond_friend: { Args: { other: string; accept: boolean }; Returns: undefined };
      friends_list: {
        Args: Record<string, never>;
        Returns: {
          friend_id: string;
          display_name: string;
          username: string | null;
          status: FriendshipStatus;
          requested_by_me: boolean;
          since: string;
        }[];
      };
      weekly_board: {
        Args: { week_start: string };
        Returns: { user_id: string; display_name: string; username: string | null; sessions: number; is_me: boolean }[];
      };
      private_fields: {
        Args: { w: string };
        Returns: { notes: string; avg_hr: number | null; exercise_notes: Json }[];
      };
      public_profiles: {
        Args: Record<string, never>;
        Returns: { user_id: string; display_name: string; username: string | null }[];
      };
      activity_days: {
        Args: { since: string };
        Returns: { user_id: string; day: string; muscu: boolean; cardio: boolean }[];
      };
      leaderboard: {
        Args: { since: string };
        Returns: {
          user_id: string;
          display_name: string;
          username: string | null;
          active_days: number;
          sessions: number;
          minutes: number;
          km: number;
          tonnage_kg: number;
          is_me: boolean;
        }[];
      };
    };
    Enums: {
      workout_category: WorkoutCategory;
      cardio_type: CardioType;
      workout_source: WorkoutSource;
      friendship_status: FriendshipStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
