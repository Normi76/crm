--
-- PostgreSQL database cluster dump
--

\restrict 6cygNHvu8w6l6ScDqvTA447wQ8hJkobSqaVgLLTygoliITf51oGKoO6Q2853uIN

SET default_transaction_read_only = off;

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;

--
-- Roles
--

CREATE ROLE khcrm;
ALTER ROLE khcrm WITH SUPERUSER INHERIT CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS;
CREATE ROLE khcrm_app;
ALTER ROLE khcrm_app WITH NOSUPERUSER INHERIT NOCREATEROLE NOCREATEDB LOGIN NOREPLICATION NOBYPASSRLS;

--
-- User Configurations
--






\unrestrict 6cygNHvu8w6l6ScDqvTA447wQ8hJkobSqaVgLLTygoliITf51oGKoO6Q2853uIN

--
-- PostgreSQL database cluster dump complete
--

