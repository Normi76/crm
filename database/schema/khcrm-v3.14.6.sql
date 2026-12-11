--
-- PostgreSQL database dump
--

\restrict RaDVAcB8GsrFh2gn6PqpMXqeP8tFLdqtnehd5z0pL0d9H1urzj95j5wnEZDLJD2

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: crm_notify_assignment(); Type: FUNCTION; Schema: public; Owner: khcrm
--

CREATE FUNCTION public.crm_notify_assignment() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF TG_TABLE_NAME='customer_team_history' THEN
 INSERT INTO crm_notifications(user_id,customer_id,message)
 SELECT (m->>'user_id')::bigint,NEW.customer_id,'Kundenbetreuung: '||CASE m->>'kind' WHEN 'owner' THEN 'Hauptverantwortung' WHEN 'deputy' THEN 'Stellvertretung' ELSE 'Mitbetreuung' END
 FROM jsonb_array_elements(NEW.new_members) m WHERE (m->>'user_id')::bigint IS DISTINCT FROM NEW.actor AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.old_members) o WHERE o->>'user_id'=m->>'user_id' AND o->>'kind'=m->>'kind');
 ELSE
 IF TG_OP='INSERT' THEN
 IF NEW.assigned_user_id IS NOT NULL AND NEW.assigned_user_id IS DISTINCT FROM NEW.created_by THEN INSERT INTO crm_notifications(user_id,customer_id,message) VALUES(NEW.assigned_user_id,NEW.customer_id,'Neue Aufgabe: '||NEW.title); END IF;
 ELSIF NEW.assigned_user_id IS NOT NULL AND NEW.assigned_user_id IS DISTINCT FROM OLD.assigned_user_id THEN
 INSERT INTO crm_notifications(user_id,customer_id,message) VALUES(NEW.assigned_user_id,NEW.customer_id,'Aufgabe zugewiesen: '||NEW.title);
 END IF;
 END IF;
 RETURN NEW;
END $$;


ALTER FUNCTION public.crm_notify_assignment() OWNER TO khcrm;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activities; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.activities (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    contact_id bigint,
    user_id bigint,
    activity_type character varying(50) NOT NULL,
    subject character varying(255) NOT NULL,
    description text,
    activity_date timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT now(),
    followup_task_id bigint,
    source_task_id bigint
);


ALTER TABLE public.activities OWNER TO khcrm;

--
-- Name: activities_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.activities_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.activities_id_seq OWNER TO khcrm;

--
-- Name: activities_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.activities_id_seq OWNED BY public.activities.id;


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    user_id bigint,
    action character varying(100) NOT NULL,
    entity_type character varying(100),
    entity_id bigint,
    old_values jsonb,
    new_values jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.audit_log OWNER TO khcrm;

--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_log_id_seq OWNER TO khcrm;

--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;


--
-- Name: campaign_history; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.campaign_history (
    id bigint NOT NULL,
    member_id bigint NOT NULL,
    actor bigint,
    kind text NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.campaign_history OWNER TO khcrm;

--
-- Name: campaign_history_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.campaign_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campaign_history_id_seq OWNER TO khcrm;

--
-- Name: campaign_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.campaign_history_id_seq OWNED BY public.campaign_history.id;


--
-- Name: campaign_members; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.campaign_members (
    id bigint NOT NULL,
    campaign_id bigint NOT NULL,
    customer_id bigint,
    data jsonb NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    assigned_user_id bigint,
    due_date date,
    notes text DEFAULT ''::text NOT NULL,
    revision bigint DEFAULT 0 NOT NULL
);


ALTER TABLE public.campaign_members OWNER TO khcrm;

--
-- Name: campaign_members_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.campaign_members_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campaign_members_id_seq OWNER TO khcrm;

--
-- Name: campaign_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.campaign_members_id_seq OWNED BY public.campaign_members.id;


--
-- Name: campaign_prospect_opportunities; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.campaign_prospect_opportunities (
    id bigint NOT NULL,
    member_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    estimated_value numeric(15,2) NOT NULL,
    probability integer NOT NULL,
    stage character varying(30) NOT NULL,
    expected_close_date date,
    assigned_user_id bigint NOT NULL,
    lost_reason text,
    revision bigint DEFAULT 0 NOT NULL,
    CONSTRAINT campaign_prospect_opportunities_estimated_value_check CHECK ((estimated_value >= (0)::numeric)),
    CONSTRAINT campaign_prospect_opportunities_probability_check CHECK (((probability >= 0) AND (probability <= 100))),
    CONSTRAINT campaign_prospect_opportunities_stage_check CHECK (((stage)::text = ANY ((ARRAY['new'::character varying, 'qualified'::character varying, 'preparation'::character varying, 'offered'::character varying, 'negotiation'::character varying, 'won'::character varying, 'lost'::character varying])::text[])))
);


ALTER TABLE public.campaign_prospect_opportunities OWNER TO khcrm;

--
-- Name: campaign_prospect_opportunities_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.campaign_prospect_opportunities_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campaign_prospect_opportunities_id_seq OWNER TO khcrm;

--
-- Name: campaign_prospect_opportunities_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.campaign_prospect_opportunities_id_seq OWNED BY public.campaign_prospect_opportunities.id;


--
-- Name: campaigns; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.campaigns (
    id bigint NOT NULL,
    name text NOT NULL,
    type text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived boolean DEFAULT false NOT NULL
);


ALTER TABLE public.campaigns OWNER TO khcrm;

--
-- Name: campaigns_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.campaigns_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.campaigns_id_seq OWNER TO khcrm;

--
-- Name: campaigns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.campaigns_id_seq OWNED BY public.campaigns.id;


--
-- Name: company_brand; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.company_brand (
    id integer NOT NULL,
    data jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT company_brand_id_check CHECK ((id = 1))
);


ALTER TABLE public.company_brand OWNER TO khcrm;

--
-- Name: contacts; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.contacts (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    external_id character varying(100),
    first_name character varying(100),
    last_name character varying(100),
    "position" character varying(150),
    department character varying(150),
    phone character varying(100),
    mobile character varying(100),
    email character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    source character varying(30) DEFAULT 'manual'::character varying,
    easytec_person_id text,
    easytec_data jsonb,
    easytec_synced_at timestamp with time zone,
    display_name text,
    crm_position text,
    easytec_inactive_at timestamp with time zone
);


ALTER TABLE public.contacts OWNER TO khcrm;

--
-- Name: contacts_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.contacts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.contacts_id_seq OWNER TO khcrm;

--
-- Name: contacts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.contacts_id_seq OWNED BY public.contacts.id;


--
-- Name: crm_login_history; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.crm_login_history (
    user_id bigint NOT NULL,
    login_at timestamp with time zone NOT NULL
);


ALTER TABLE public.crm_login_history OWNER TO khcrm;

--
-- Name: crm_login_stats; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.crm_login_stats (
    user_id bigint NOT NULL,
    last_seen timestamp with time zone NOT NULL,
    last_login timestamp with time zone NOT NULL,
    login_count bigint DEFAULT 0 NOT NULL
);


ALTER TABLE public.crm_login_stats OWNER TO khcrm;

--
-- Name: crm_modules; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.crm_modules (
    module_key text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by bigint
);


ALTER TABLE public.crm_modules OWNER TO khcrm;

--
-- Name: crm_notifications; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.crm_notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    customer_id bigint,
    message text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone
);


ALTER TABLE public.crm_notifications OWNER TO khcrm;

--
-- Name: crm_notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

ALTER TABLE public.crm_notifications ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.crm_notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_favorites; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_favorites (
    user_id bigint NOT NULL,
    customer_id bigint NOT NULL
);


ALTER TABLE public.customer_favorites OWNER TO khcrm;

--
-- Name: customer_recent_views; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_recent_views (
    user_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    viewed_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.customer_recent_views OWNER TO khcrm;

--
-- Name: customer_team; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_team (
    customer_id bigint NOT NULL,
    user_id bigint NOT NULL,
    kind text NOT NULL,
    CONSTRAINT customer_team_kind_check CHECK ((kind = ANY (ARRAY['owner'::text, 'member'::text, 'deputy'::text])))
);


ALTER TABLE public.customer_team OWNER TO khcrm;

--
-- Name: customer_team_history; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_team_history (
    id bigint NOT NULL,
    customer_id bigint,
    actor bigint,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    old_members jsonb NOT NULL,
    new_members jsonb NOT NULL
);


ALTER TABLE public.customer_team_history OWNER TO khcrm;

--
-- Name: customer_team_history_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

ALTER TABLE public.customer_team_history ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.customer_team_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_team_presence; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_team_presence (
    customer_id bigint NOT NULL,
    user_id bigint NOT NULL,
    seen_at timestamp with time zone NOT NULL
);


ALTER TABLE public.customer_team_presence OWNER TO khcrm;

--
-- Name: customer_team_version; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_team_version (
    customer_id bigint NOT NULL,
    version integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.customer_team_version OWNER TO khcrm;

--
-- Name: customer_visit_geo; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_visit_geo (
    customer_id bigint NOT NULL,
    lat double precision NOT NULL,
    lon double precision NOT NULL,
    address_key text NOT NULL,
    CONSTRAINT customer_visit_geo_lat_check CHECK (((lat >= ('-90'::integer)::double precision) AND (lat <= (90)::double precision))),
    CONSTRAINT customer_visit_geo_lon_check CHECK (((lon >= ('-180'::integer)::double precision) AND (lon <= (180)::double precision)))
);


ALTER TABLE public.customer_visit_geo OWNER TO khcrm;

--
-- Name: customer_visit_profiles; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_visit_profiles (
    customer_id bigint NOT NULL,
    class text NOT NULL,
    interval_days integer,
    manual_need boolean DEFAULT false NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    CONSTRAINT customer_visit_profiles_class_check CHECK ((class = ANY (ARRAY['U'::text, 'A'::text, 'B'::text, 'C'::text, 'D'::text]))),
    CONSTRAINT customer_visit_profiles_interval_days_check CHECK (((interval_days >= 1) AND (interval_days <= 3650)))
);


ALTER TABLE public.customer_visit_profiles OWNER TO khcrm;

--
-- Name: customer_visit_settings; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_visit_settings (
    id integer NOT NULL,
    a_days integer DEFAULT 90 NOT NULL,
    b_days integer DEFAULT 180 NOT NULL,
    c_days integer DEFAULT 365 NOT NULL,
    decline integer DEFAULT 25 NOT NULL,
    raised integer DEFAULT 30 NOT NULL,
    high integer DEFAULT 60 NOT NULL,
    CONSTRAINT customer_visit_settings_id_check CHECK ((id = 1))
);


ALTER TABLE public.customer_visit_settings OWNER TO khcrm;

--
-- Name: customer_visit_tours; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_visit_tours (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    title text NOT NULL,
    tour_date date NOT NULL,
    stops jsonb NOT NULL,
    planning jsonb DEFAULT '{}'::jsonb NOT NULL
);


ALTER TABLE public.customer_visit_tours OWNER TO khcrm;

--
-- Name: customer_visit_tours_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.customer_visit_tours_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_visit_tours_id_seq OWNER TO khcrm;

--
-- Name: customer_visit_tours_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.customer_visit_tours_id_seq OWNED BY public.customer_visit_tours.id;


--
-- Name: customer_visits; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customer_visits (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    user_id bigint NOT NULL,
    visit_date date NOT NULL,
    status text NOT NULL,
    subject text NOT NULL,
    contact text NOT NULL,
    report text NOT NULL,
    need text NOT NULL,
    category text NOT NULL,
    potential text NOT NULL,
    created_by bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    visit_time time without time zone,
    duration_minutes integer DEFAULT 60 NOT NULL,
    actual_visit_date date,
    status_reason text DEFAULT ''::text NOT NULL,
    outlook_event_id text,
    outlook_owner_id bigint,
    outlook_sync_status text DEFAULT 'legacy'::text NOT NULL,
    outlook_sync_error text DEFAULT ''::text NOT NULL,
    outlook_synced_at timestamp with time zone,
    outlook_generation integer DEFAULT 0 NOT NULL,
    CONSTRAINT customer_visits_duration_v393 CHECK (((duration_minutes >= 15) AND (duration_minutes <= 480))),
    CONSTRAINT customer_visits_status_check CHECK ((status = ANY (ARRAY['planned'::text, 'completed'::text, 'cancelled'::text, 'no_show'::text])))
);


ALTER TABLE public.customer_visits OWNER TO khcrm;

--
-- Name: customer_visits_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.customer_visits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_visits_id_seq OWNER TO khcrm;

--
-- Name: customer_visits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.customer_visits_id_seq OWNED BY public.customer_visits.id;


--
-- Name: customers; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.customers (
    id bigint NOT NULL,
    customer_number character varying(50) NOT NULL,
    external_id character varying(100),
    company_name character varying(255) NOT NULL,
    street character varying(255),
    zip_code character varying(20),
    city character varying(100),
    country character varying(100) DEFAULT 'Deutschland'::character varying,
    phone character varying(100),
    email character varying(255),
    website character varying(255),
    status character varying(30) DEFAULT 'active'::character varying,
    source character varying(30) DEFAULT 'manual'::character varying,
    revenue numeric(15,2) DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    easytec_person_id text,
    easytec_data jsonb,
    easytec_synced_at timestamp with time zone
);


ALTER TABLE public.customers OWNER TO khcrm;

--
-- Name: customers_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.customers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customers_id_seq OWNER TO khcrm;

--
-- Name: customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;


--
-- Name: easytec_schedule; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.easytec_schedule (
    id integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    interval_minutes integer DEFAULT 60 NOT NULL,
    next_run timestamp with time zone,
    CONSTRAINT easytec_schedule_id_check CHECK ((id = 1)),
    CONSTRAINT easytec_schedule_interval_minutes_check CHECK ((interval_minutes = ANY (ARRAY[5, 15, 30, 60, 120, 240, 720, 1440])))
);


ALTER TABLE public.easytec_schedule OWNER TO khcrm;

--
-- Name: easytec_sync_log; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.easytec_sync_log (
    id bigint NOT NULL,
    user_id bigint,
    started_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    finished_at timestamp with time zone,
    status character varying(30) NOT NULL,
    statistics jsonb,
    error_message text
);


ALTER TABLE public.easytec_sync_log OWNER TO khcrm;

--
-- Name: easytec_sync_log_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.easytec_sync_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.easytec_sync_log_id_seq OWNER TO khcrm;

--
-- Name: easytec_sync_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.easytec_sync_log_id_seq OWNED BY public.easytec_sync_log.id;


--
-- Name: favorite_handovers; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.favorite_handovers (
    id bigint NOT NULL,
    actor bigint NOT NULL,
    recipients bigint[] NOT NULL,
    customer_ids bigint[] NOT NULL,
    transfer boolean NOT NULL,
    keep_previous boolean NOT NULL,
    remove_own boolean NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.favorite_handovers OWNER TO khcrm;

--
-- Name: favorite_handovers_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.favorite_handovers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.favorite_handovers_id_seq OWNER TO khcrm;

--
-- Name: favorite_handovers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.favorite_handovers_id_seq OWNED BY public.favorite_handovers.id;


--
-- Name: notes; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.notes (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    user_id bigint,
    content text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.notes OWNER TO khcrm;

--
-- Name: notes_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.notes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notes_id_seq OWNER TO khcrm;

--
-- Name: notes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.notes_id_seq OWNED BY public.notes.id;


--
-- Name: offer_calculation; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.offer_calculation (
    id integer NOT NULL,
    rules jsonb DEFAULT '{}'::jsonb NOT NULL,
    overrides jsonb DEFAULT '[]'::jsonb NOT NULL,
    revision integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT offer_calculation_id_check CHECK ((id = 1))
);


ALTER TABLE public.offer_calculation OWNER TO khcrm;

--
-- Name: offer_employee_mapping; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.offer_employee_mapping (
    employee character varying(10) NOT NULL,
    user_id bigint NOT NULL
);


ALTER TABLE public.offer_employee_mapping OWNER TO khcrm;

--
-- Name: offer_followup_history; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.offer_followup_history (
    id bigint NOT NULL,
    offer_number character varying(20),
    actor bigint,
    data jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.offer_followup_history OWNER TO khcrm;

--
-- Name: offer_followup_history_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.offer_followup_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.offer_followup_history_id_seq OWNER TO khcrm;

--
-- Name: offer_followup_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.offer_followup_history_id_seq OWNED BY public.offer_followup_history.id;


--
-- Name: offer_followup_settings; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.offer_followup_settings (
    id integer NOT NULL,
    data jsonb NOT NULL,
    CONSTRAINT offer_followup_settings_id_check CHECK ((id = 1))
);


ALTER TABLE public.offer_followup_settings OWNER TO khcrm;

--
-- Name: offer_followups; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.offer_followups (
    offer_number character varying(20) NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    due date,
    owner bigint,
    revision bigint DEFAULT 0 NOT NULL
);


ALTER TABLE public.offer_followups OWNER TO khcrm;

--
-- Name: opportunities; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.opportunities (
    id bigint NOT NULL,
    customer_id bigint NOT NULL,
    assigned_user_id bigint,
    title character varying(255) NOT NULL,
    description text,
    estimated_value numeric(15,2) DEFAULT 0,
    probability integer DEFAULT 0,
    stage character varying(50) DEFAULT 'new'::character varying,
    expected_close_date date,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    easytec_offer_number character varying(100),
    closed_at timestamp with time zone,
    lost_reason text,
    revision bigint DEFAULT 0 NOT NULL,
    campaign_member_id bigint,
    CONSTRAINT opportunities_probability_check CHECK (((probability >= 0) AND (probability <= 100)))
);


ALTER TABLE public.opportunities OWNER TO khcrm;

--
-- Name: opportunities_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.opportunities_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.opportunities_id_seq OWNER TO khcrm;

--
-- Name: opportunities_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.opportunities_id_seq OWNED BY public.opportunities.id;


--
-- Name: opportunity_history; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.opportunity_history (
    id bigint NOT NULL,
    opportunity_id bigint NOT NULL,
    user_id bigint,
    old_stage character varying(50),
    new_stage character varying(50) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.opportunity_history OWNER TO khcrm;

--
-- Name: opportunity_history_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.opportunity_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.opportunity_history_id_seq OWNER TO khcrm;

--
-- Name: opportunity_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.opportunity_history_id_seq OWNED BY public.opportunity_history.id;


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.tasks (
    id bigint NOT NULL,
    customer_id bigint,
    assigned_user_id bigint,
    title character varying(255) NOT NULL,
    description text,
    due_date timestamp with time zone,
    priority character varying(20) DEFAULT 'normal'::character varying,
    status character varying(30) DEFAULT 'open'::character varying,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    source_visit_id bigint,
    visit_request_id uuid,
    campaign_member_id bigint,
    offer_number character varying(20),
    CONSTRAINT tasks_valid_priority CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'normal'::character varying, 'high'::character varying, 'urgent'::character varying])::text[]))),
    CONSTRAINT tasks_valid_status CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.tasks OWNER TO khcrm;

--
-- Name: tasks_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.tasks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tasks_id_seq OWNER TO khcrm;

--
-- Name: tasks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.tasks_id_seq OWNED BY public.tasks.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: khcrm
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    entra_object_id character varying(100),
    display_name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    role character varying(30) DEFAULT 'user'::character varying,
    active boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.users OWNER TO khcrm;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: khcrm
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO khcrm;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: khcrm
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: activities id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities ALTER COLUMN id SET DEFAULT nextval('public.activities_id_seq'::regclass);


--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);


--
-- Name: campaign_history id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_history ALTER COLUMN id SET DEFAULT nextval('public.campaign_history_id_seq'::regclass);


--
-- Name: campaign_members id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_members ALTER COLUMN id SET DEFAULT nextval('public.campaign_members_id_seq'::regclass);


--
-- Name: campaign_prospect_opportunities id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_prospect_opportunities ALTER COLUMN id SET DEFAULT nextval('public.campaign_prospect_opportunities_id_seq'::regclass);


--
-- Name: campaigns id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaigns ALTER COLUMN id SET DEFAULT nextval('public.campaigns_id_seq'::regclass);


--
-- Name: contacts id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.contacts ALTER COLUMN id SET DEFAULT nextval('public.contacts_id_seq'::regclass);


--
-- Name: customer_visit_tours id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_tours ALTER COLUMN id SET DEFAULT nextval('public.customer_visit_tours_id_seq'::regclass);


--
-- Name: customer_visits id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits ALTER COLUMN id SET DEFAULT nextval('public.customer_visits_id_seq'::regclass);


--
-- Name: customers id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);


--
-- Name: easytec_sync_log id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.easytec_sync_log ALTER COLUMN id SET DEFAULT nextval('public.easytec_sync_log_id_seq'::regclass);


--
-- Name: favorite_handovers id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.favorite_handovers ALTER COLUMN id SET DEFAULT nextval('public.favorite_handovers_id_seq'::regclass);


--
-- Name: notes id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.notes ALTER COLUMN id SET DEFAULT nextval('public.notes_id_seq'::regclass);


--
-- Name: offer_followup_history id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followup_history ALTER COLUMN id SET DEFAULT nextval('public.offer_followup_history_id_seq'::regclass);


--
-- Name: opportunities id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities ALTER COLUMN id SET DEFAULT nextval('public.opportunities_id_seq'::regclass);


--
-- Name: opportunity_history id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunity_history ALTER COLUMN id SET DEFAULT nextval('public.opportunity_history_id_seq'::regclass);


--
-- Name: tasks id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks ALTER COLUMN id SET DEFAULT nextval('public.tasks_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: campaign_history campaign_history_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_history
    ADD CONSTRAINT campaign_history_pkey PRIMARY KEY (id);


--
-- Name: campaign_members campaign_members_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_pkey PRIMARY KEY (id);


--
-- Name: campaign_prospect_opportunities campaign_prospect_opportunities_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_prospect_opportunities
    ADD CONSTRAINT campaign_prospect_opportunities_pkey PRIMARY KEY (id);


--
-- Name: campaigns campaigns_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_pkey PRIMARY KEY (id);


--
-- Name: company_brand company_brand_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.company_brand
    ADD CONSTRAINT company_brand_pkey PRIMARY KEY (id);


--
-- Name: contacts contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_pkey PRIMARY KEY (id);


--
-- Name: crm_login_stats crm_login_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_login_stats
    ADD CONSTRAINT crm_login_stats_pkey PRIMARY KEY (user_id);


--
-- Name: crm_modules crm_modules_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_modules
    ADD CONSTRAINT crm_modules_pkey PRIMARY KEY (module_key);


--
-- Name: crm_notifications crm_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_notifications
    ADD CONSTRAINT crm_notifications_pkey PRIMARY KEY (id);


--
-- Name: customer_favorites customer_favorites_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_favorites
    ADD CONSTRAINT customer_favorites_pkey PRIMARY KEY (user_id, customer_id);


--
-- Name: customer_recent_views customer_recent_views_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_recent_views
    ADD CONSTRAINT customer_recent_views_pkey PRIMARY KEY (user_id, customer_id);


--
-- Name: customer_team_history customer_team_history_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_history
    ADD CONSTRAINT customer_team_history_pkey PRIMARY KEY (id);


--
-- Name: customer_team customer_team_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team
    ADD CONSTRAINT customer_team_pkey PRIMARY KEY (customer_id, user_id);


--
-- Name: customer_team_presence customer_team_presence_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_presence
    ADD CONSTRAINT customer_team_presence_pkey PRIMARY KEY (customer_id, user_id);


--
-- Name: customer_team_version customer_team_version_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_version
    ADD CONSTRAINT customer_team_version_pkey PRIMARY KEY (customer_id);


--
-- Name: customer_visit_geo customer_visit_geo_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_geo
    ADD CONSTRAINT customer_visit_geo_pkey PRIMARY KEY (customer_id);


--
-- Name: customer_visit_profiles customer_visit_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_profiles
    ADD CONSTRAINT customer_visit_profiles_pkey PRIMARY KEY (customer_id);


--
-- Name: customer_visit_settings customer_visit_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_settings
    ADD CONSTRAINT customer_visit_settings_pkey PRIMARY KEY (id);


--
-- Name: customer_visit_tours customer_visit_tours_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_tours
    ADD CONSTRAINT customer_visit_tours_pkey PRIMARY KEY (id);


--
-- Name: customer_visits customer_visits_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits
    ADD CONSTRAINT customer_visits_pkey PRIMARY KEY (id);


--
-- Name: customers customers_customer_number_key; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_customer_number_key UNIQUE (customer_number);


--
-- Name: customers customers_external_id_key; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_external_id_key UNIQUE (external_id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: easytec_schedule easytec_schedule_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.easytec_schedule
    ADD CONSTRAINT easytec_schedule_pkey PRIMARY KEY (id);


--
-- Name: easytec_sync_log easytec_sync_log_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.easytec_sync_log
    ADD CONSTRAINT easytec_sync_log_pkey PRIMARY KEY (id);


--
-- Name: favorite_handovers favorite_handovers_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.favorite_handovers
    ADD CONSTRAINT favorite_handovers_pkey PRIMARY KEY (id);


--
-- Name: notes notes_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_pkey PRIMARY KEY (id);


--
-- Name: offer_calculation offer_calculation_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_calculation
    ADD CONSTRAINT offer_calculation_pkey PRIMARY KEY (id);


--
-- Name: offer_employee_mapping offer_employee_mapping_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_employee_mapping
    ADD CONSTRAINT offer_employee_mapping_pkey PRIMARY KEY (employee);


--
-- Name: offer_followup_history offer_followup_history_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followup_history
    ADD CONSTRAINT offer_followup_history_pkey PRIMARY KEY (id);


--
-- Name: offer_followup_settings offer_followup_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followup_settings
    ADD CONSTRAINT offer_followup_settings_pkey PRIMARY KEY (id);


--
-- Name: offer_followups offer_followups_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followups
    ADD CONSTRAINT offer_followups_pkey PRIMARY KEY (offer_number);


--
-- Name: opportunities opportunities_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities
    ADD CONSTRAINT opportunities_pkey PRIMARY KEY (id);


--
-- Name: opportunity_history opportunity_history_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunity_history
    ADD CONSTRAINT opportunity_history_pkey PRIMARY KEY (id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_entra_object_id_key; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_entra_object_id_key UNIQUE (entra_object_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: activities_source_task_unique; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE UNIQUE INDEX activities_source_task_unique ON public.activities USING btree (source_task_id) WHERE (source_task_id IS NOT NULL);


--
-- Name: campaign_history_member_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX campaign_history_member_idx ON public.campaign_history USING btree (member_id, id);


--
-- Name: campaign_members_campaign_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX campaign_members_campaign_idx ON public.campaign_members USING btree (campaign_id);


--
-- Name: campaign_prospect_opportunities_member_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX campaign_prospect_opportunities_member_idx ON public.campaign_prospect_opportunities USING btree (member_id);


--
-- Name: campaigns_name_unique; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE UNIQUE INDEX campaigns_name_unique ON public.campaigns USING btree (lower(name));


--
-- Name: crm_login_history_at_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX crm_login_history_at_idx ON public.crm_login_history USING btree (login_at);


--
-- Name: crm_notifications_user; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX crm_notifications_user ON public.crm_notifications USING btree (user_id, id DESC);


--
-- Name: customer_team_one_owner; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE UNIQUE INDEX customer_team_one_owner ON public.customer_team USING btree (customer_id) WHERE (kind = 'owner'::text);


--
-- Name: customer_team_user; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX customer_team_user ON public.customer_team USING btree (user_id);


--
-- Name: customer_visits_customer_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX customer_visits_customer_idx ON public.customer_visits USING btree (customer_id, visit_date);


--
-- Name: idx_activities_customer; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_activities_customer ON public.activities USING btree (customer_id);


--
-- Name: idx_activities_date; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_activities_date ON public.activities USING btree (activity_date DESC);


--
-- Name: idx_contacts_customer; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_contacts_customer ON public.contacts USING btree (customer_id);


--
-- Name: idx_contacts_customer_external; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE UNIQUE INDEX idx_contacts_customer_external ON public.contacts USING btree (customer_id, external_id);


--
-- Name: idx_customers_company; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_customers_company ON public.customers USING btree (company_name);


--
-- Name: idx_customers_easytec_person; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_customers_easytec_person ON public.customers USING btree (easytec_person_id);


--
-- Name: idx_notes_customer; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_notes_customer ON public.notes USING btree (customer_id);


--
-- Name: idx_opportunities_customer; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_opportunities_customer ON public.opportunities USING btree (customer_id);


--
-- Name: idx_opportunity_history; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_opportunity_history ON public.opportunity_history USING btree (opportunity_id, created_at);


--
-- Name: idx_opportunity_stage; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_opportunity_stage ON public.opportunities USING btree (stage);


--
-- Name: idx_tasks_assigned_user; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_tasks_assigned_user ON public.tasks USING btree (assigned_user_id);


--
-- Name: idx_tasks_customer; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_tasks_customer ON public.tasks USING btree (customer_id);


--
-- Name: idx_tasks_due_date; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX idx_tasks_due_date ON public.tasks USING btree (due_date);


--
-- Name: opportunities_campaign_member_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX opportunities_campaign_member_idx ON public.opportunities USING btree (campaign_member_id);


--
-- Name: tasks_campaign_member_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX tasks_campaign_member_idx ON public.tasks USING btree (campaign_member_id);


--
-- Name: tasks_offer_number_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX tasks_offer_number_idx ON public.tasks USING btree (offer_number);


--
-- Name: tasks_source_visit_idx; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE INDEX tasks_source_visit_idx ON public.tasks USING btree (source_visit_id);


--
-- Name: tasks_visit_request_unique; Type: INDEX; Schema: public; Owner: khcrm
--

CREATE UNIQUE INDEX tasks_visit_request_unique ON public.tasks USING btree (created_by, visit_request_id);


--
-- Name: tasks crm_notify_task; Type: TRIGGER; Schema: public; Owner: khcrm
--

CREATE TRIGGER crm_notify_task AFTER INSERT OR UPDATE OF assigned_user_id ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.crm_notify_assignment();


--
-- Name: customer_team_history crm_notify_team; Type: TRIGGER; Schema: public; Owner: khcrm
--

CREATE TRIGGER crm_notify_team AFTER INSERT ON public.customer_team_history FOR EACH ROW EXECUTE FUNCTION public.crm_notify_assignment();


--
-- Name: activities activities_contact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES public.contacts(id);


--
-- Name: activities activities_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: activities activities_followup_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_followup_task_id_fkey FOREIGN KEY (followup_task_id) REFERENCES public.tasks(id) ON DELETE SET NULL;


--
-- Name: activities activities_source_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_source_task_id_fkey FOREIGN KEY (source_task_id) REFERENCES public.tasks(id) ON DELETE SET NULL;


--
-- Name: activities activities_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: audit_log audit_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: campaign_history campaign_history_actor_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_history
    ADD CONSTRAINT campaign_history_actor_fkey FOREIGN KEY (actor) REFERENCES public.users(id);


--
-- Name: campaign_history campaign_history_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_history
    ADD CONSTRAINT campaign_history_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.campaign_members(id) ON DELETE RESTRICT;


--
-- Name: campaign_members campaign_members_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.users(id);


--
-- Name: campaign_members campaign_members_campaign_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES public.campaigns(id) ON DELETE CASCADE;


--
-- Name: campaign_members campaign_members_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_members
    ADD CONSTRAINT campaign_members_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: campaign_prospect_opportunities campaign_prospect_opportunities_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_prospect_opportunities
    ADD CONSTRAINT campaign_prospect_opportunities_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.users(id);


--
-- Name: campaign_prospect_opportunities campaign_prospect_opportunities_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaign_prospect_opportunities
    ADD CONSTRAINT campaign_prospect_opportunities_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.campaign_members(id) ON DELETE RESTRICT;


--
-- Name: campaigns campaigns_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.campaigns
    ADD CONSTRAINT campaigns_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: contacts contacts_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: crm_login_history crm_login_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_login_history
    ADD CONSTRAINT crm_login_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: crm_login_stats crm_login_stats_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_login_stats
    ADD CONSTRAINT crm_login_stats_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: crm_modules crm_modules_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_modules
    ADD CONSTRAINT crm_modules_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: crm_notifications crm_notifications_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_notifications
    ADD CONSTRAINT crm_notifications_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: crm_notifications crm_notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.crm_notifications
    ADD CONSTRAINT crm_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: customer_favorites customer_favorites_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_favorites
    ADD CONSTRAINT customer_favorites_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_favorites customer_favorites_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_favorites
    ADD CONSTRAINT customer_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: customer_recent_views customer_recent_views_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_recent_views
    ADD CONSTRAINT customer_recent_views_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_recent_views customer_recent_views_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_recent_views
    ADD CONSTRAINT customer_recent_views_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: customer_team customer_team_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team
    ADD CONSTRAINT customer_team_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_team_history customer_team_history_actor_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_history
    ADD CONSTRAINT customer_team_history_actor_fkey FOREIGN KEY (actor) REFERENCES public.users(id);


--
-- Name: customer_team_history customer_team_history_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_history
    ADD CONSTRAINT customer_team_history_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_team_presence customer_team_presence_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_presence
    ADD CONSTRAINT customer_team_presence_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_team_presence customer_team_presence_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_presence
    ADD CONSTRAINT customer_team_presence_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: customer_team customer_team_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team
    ADD CONSTRAINT customer_team_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: customer_team_version customer_team_version_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_team_version
    ADD CONSTRAINT customer_team_version_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_visit_geo customer_visit_geo_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_geo
    ADD CONSTRAINT customer_visit_geo_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_visit_profiles customer_visit_profiles_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_profiles
    ADD CONSTRAINT customer_visit_profiles_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_visit_tours customer_visit_tours_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visit_tours
    ADD CONSTRAINT customer_visit_tours_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: customer_visits customer_visits_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits
    ADD CONSTRAINT customer_visits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: customer_visits customer_visits_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits
    ADD CONSTRAINT customer_visits_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: customer_visits customer_visits_outlook_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits
    ADD CONSTRAINT customer_visits_outlook_owner_id_fkey FOREIGN KEY (outlook_owner_id) REFERENCES public.users(id);


--
-- Name: customer_visits customer_visits_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.customer_visits
    ADD CONSTRAINT customer_visits_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: easytec_sync_log easytec_sync_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.easytec_sync_log
    ADD CONSTRAINT easytec_sync_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: notes notes_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: notes notes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: offer_employee_mapping offer_employee_mapping_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_employee_mapping
    ADD CONSTRAINT offer_employee_mapping_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: offer_followup_history offer_followup_history_actor_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followup_history
    ADD CONSTRAINT offer_followup_history_actor_fkey FOREIGN KEY (actor) REFERENCES public.users(id);


--
-- Name: offer_followup_history offer_followup_history_offer_number_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followup_history
    ADD CONSTRAINT offer_followup_history_offer_number_fkey FOREIGN KEY (offer_number) REFERENCES public.offer_followups(offer_number);


--
-- Name: offer_followups offer_followups_owner_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.offer_followups
    ADD CONSTRAINT offer_followups_owner_fkey FOREIGN KEY (owner) REFERENCES public.users(id);


--
-- Name: opportunities opportunities_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities
    ADD CONSTRAINT opportunities_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.users(id);


--
-- Name: opportunities opportunities_campaign_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities
    ADD CONSTRAINT opportunities_campaign_member_id_fkey FOREIGN KEY (campaign_member_id) REFERENCES public.campaign_members(id) ON DELETE RESTRICT;


--
-- Name: opportunities opportunities_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities
    ADD CONSTRAINT opportunities_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: opportunities opportunities_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunities
    ADD CONSTRAINT opportunities_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: opportunity_history opportunity_history_opportunity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunity_history
    ADD CONSTRAINT opportunity_history_opportunity_id_fkey FOREIGN KEY (opportunity_id) REFERENCES public.opportunities(id) ON DELETE RESTRICT;


--
-- Name: opportunity_history opportunity_history_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.opportunity_history
    ADD CONSTRAINT opportunity_history_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: tasks tasks_assigned_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES public.users(id);


--
-- Name: tasks tasks_campaign_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_campaign_member_id_fkey FOREIGN KEY (campaign_member_id) REFERENCES public.campaign_members(id) ON DELETE RESTRICT;


--
-- Name: tasks tasks_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: tasks tasks_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);


--
-- Name: tasks tasks_offer_number_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_offer_number_fkey FOREIGN KEY (offer_number) REFERENCES public.offer_followups(offer_number);


--
-- Name: tasks tasks_source_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: khcrm
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_source_visit_id_fkey FOREIGN KEY (source_visit_id) REFERENCES public.customer_visits(id) ON DELETE SET NULL;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT USAGE ON SCHEMA public TO khcrm_app;


--
-- Name: TABLE activities; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.activities TO khcrm_app;


--
-- Name: SEQUENCE activities_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.activities_id_seq TO khcrm_app;


--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT ON TABLE public.audit_log TO khcrm_app;


--
-- Name: SEQUENCE audit_log_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT USAGE ON SEQUENCE public.audit_log_id_seq TO khcrm_app;


--
-- Name: TABLE campaign_history; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT ON TABLE public.campaign_history TO khcrm_app;


--
-- Name: SEQUENCE campaign_history_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.campaign_history_id_seq TO khcrm_app;


--
-- Name: TABLE campaign_members; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.campaign_members TO khcrm_app;


--
-- Name: SEQUENCE campaign_members_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.campaign_members_id_seq TO khcrm_app;


--
-- Name: TABLE campaign_prospect_opportunities; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.campaign_prospect_opportunities TO khcrm_app;


--
-- Name: SEQUENCE campaign_prospect_opportunities_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.campaign_prospect_opportunities_id_seq TO khcrm_app;


--
-- Name: TABLE campaigns; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.campaigns TO khcrm_app;


--
-- Name: SEQUENCE campaigns_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.campaigns_id_seq TO khcrm_app;


--
-- Name: TABLE company_brand; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,UPDATE ON TABLE public.company_brand TO khcrm_app;


--
-- Name: TABLE contacts; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.contacts TO khcrm_app;


--
-- Name: COLUMN contacts.crm_position; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT(crm_position),UPDATE(crm_position) ON TABLE public.contacts TO khcrm_app;


--
-- Name: SEQUENCE contacts_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.contacts_id_seq TO khcrm_app;


--
-- Name: TABLE crm_login_history; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.crm_login_history TO khcrm_app;


--
-- Name: TABLE crm_login_stats; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.crm_login_stats TO khcrm_app;


--
-- Name: TABLE crm_modules; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,UPDATE ON TABLE public.crm_modules TO khcrm_app;


--
-- Name: TABLE crm_notifications; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.crm_notifications TO khcrm_app;


--
-- Name: SEQUENCE crm_notifications_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.crm_notifications_id_seq TO khcrm_app;


--
-- Name: TABLE customer_favorites; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_favorites TO khcrm_app;


--
-- Name: TABLE customer_recent_views; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_recent_views TO khcrm_app;


--
-- Name: TABLE customer_team; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_team TO khcrm_app;


--
-- Name: TABLE customer_team_history; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT ON TABLE public.customer_team_history TO khcrm_app;


--
-- Name: SEQUENCE customer_team_history_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.customer_team_history_id_seq TO khcrm_app;


--
-- Name: TABLE customer_team_presence; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_team_presence TO khcrm_app;


--
-- Name: TABLE customer_team_version; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_team_version TO khcrm_app;


--
-- Name: TABLE customer_visit_geo; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.customer_visit_geo TO khcrm_app;


--
-- Name: TABLE customer_visit_profiles; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.customer_visit_profiles TO khcrm_app;


--
-- Name: TABLE customer_visit_settings; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.customer_visit_settings TO khcrm_app;


--
-- Name: TABLE customer_visit_tours; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.customer_visit_tours TO khcrm_app;


--
-- Name: SEQUENCE customer_visit_tours_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.customer_visit_tours_id_seq TO khcrm_app;


--
-- Name: TABLE customer_visits; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.customer_visits TO khcrm_app;


--
-- Name: SEQUENCE customer_visits_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.customer_visits_id_seq TO khcrm_app;


--
-- Name: TABLE customers; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.customers TO khcrm_app;


--
-- Name: SEQUENCE customers_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.customers_id_seq TO khcrm_app;


--
-- Name: TABLE easytec_schedule; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,UPDATE ON TABLE public.easytec_schedule TO khcrm_app;


--
-- Name: TABLE easytec_sync_log; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.easytec_sync_log TO khcrm_app;


--
-- Name: SEQUENCE easytec_sync_log_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.easytec_sync_log_id_seq TO khcrm_app;


--
-- Name: TABLE favorite_handovers; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT ON TABLE public.favorite_handovers TO khcrm_app;


--
-- Name: SEQUENCE favorite_handovers_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.favorite_handovers_id_seq TO khcrm_app;


--
-- Name: TABLE notes; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE ON TABLE public.notes TO khcrm_app;


--
-- Name: SEQUENCE notes_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.notes_id_seq TO khcrm_app;


--
-- Name: TABLE offer_calculation; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,UPDATE ON TABLE public.offer_calculation TO khcrm_app;


--
-- Name: TABLE offer_employee_mapping; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.offer_employee_mapping TO khcrm_app;


--
-- Name: TABLE offer_followup_history; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.offer_followup_history TO khcrm_app;


--
-- Name: SEQUENCE offer_followup_history_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.offer_followup_history_id_seq TO khcrm_app;


--
-- Name: TABLE offer_followup_settings; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.offer_followup_settings TO khcrm_app;


--
-- Name: TABLE offer_followups; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.offer_followups TO khcrm_app;


--
-- Name: TABLE opportunities; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.opportunities TO khcrm_app;


--
-- Name: SEQUENCE opportunities_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.opportunities_id_seq TO khcrm_app;


--
-- Name: TABLE opportunity_history; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT ON TABLE public.opportunity_history TO khcrm_app;


--
-- Name: SEQUENCE opportunity_history_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.opportunity_history_id_seq TO khcrm_app;


--
-- Name: TABLE tasks; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tasks TO khcrm_app;


--
-- Name: SEQUENCE tasks_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.tasks_id_seq TO khcrm_app;


--
-- Name: TABLE users; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,INSERT,UPDATE ON TABLE public.users TO khcrm_app;


--
-- Name: SEQUENCE users_id_seq; Type: ACL; Schema: public; Owner: khcrm
--

GRANT SELECT,USAGE ON SEQUENCE public.users_id_seq TO khcrm_app;


--
-- PostgreSQL database dump complete
--

\unrestrict RaDVAcB8GsrFh2gn6PqpMXqeP8tFLdqtnehd5z0pL0d9H1urzj95j5wnEZDLJD2

