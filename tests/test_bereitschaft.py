"""Bereitschaft: Reserve zuhause (REP) und Standby am Flughafen (SB_/STBY)."""
from datetime import timedelta

from conftest import leg, utc


def _plan():
    return [
        leg("REP", None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T23:00", kategorie="standby"),
        leg("SB_S_LR_FF", None, "FRA", "FRA", "2026-12-19T04:00", "2026-12-19T16:00", kategorie="standby"),
        leg(None, "LH400", "FRA", "JFK", "2026-12-21T10:00", "2026-12-21T18:00"),
        leg(None, "LH401", "JFK", "FRA", "2026-12-23T00:00", "2026-12-23T08:00"),
    ]


def test_reserve_zuhause_ohne_anreise(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"})._umlaeufe(_plan())
    assert u[0]["code"] == "REP"
    assert u[0]["bereitschaft"] == "zuhause"
    assert u[0]["vor_ort"] is None


def test_standby_erst_90_minuten_nach_beginn(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"})._umlaeufe(_plan())
    assert u[1]["bereitschaft"] == "flughafen"
    assert u[1]["vor_ort"] == utc("2026-12-19T05:30")
    assert u[1]["puffer_minuten"] == 0


def test_flug_unveraendert_mit_puffer(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"}, optionen={"puffer_minuten": 30})._umlaeufe(_plan())
    assert u[2]["bereitschaft"] is None
    assert u[2]["vor_ort"] == utc("2026-12-21T09:30")


def test_meldezeit_einstellbar(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"standby_meldezeit_minuten": 60})
    assert k._umlaeufe(_plan())[1]["vor_ort"] == utc("2026-12-19T05:00")


def test_eigene_reserveliste_ergaenzt_die_symbolliste(coordinator):
    plan = [leg("XYZ_RES", None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T23:00", kategorie="standby")]
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"codes_reserve_zuhause": ["XYZ_RES"]})
    assert k._umlaeufe(plan)[0]["bereitschaft"] == "zuhause"


def test_unbekannter_bereitschaftscode_plant_mit_anreise(coordinator):
    plan = [leg("XYZ", None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T23:00", kategorie="standby")]
    u = coordinator(profil={"base_airport": "EDDF"})._umlaeufe(plan)
    assert u[0]["bereitschaft"] == "flughafen" and u[0]["vor_ort"] == utc("2026-12-17T06:30")


def test_standby_airport_ab_beginn_vor_ort(coordinator):
    plan = [leg("SBAO", None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T17:00", kategorie="standby")]
    u = coordinator(profil={"base_airport": "EDDF"}, optionen={"puffer_minuten": 15})._umlaeufe(plan)
    assert u[0]["bereitschaft"] == "flughafen_ab_beginn"
    assert u[0]["vor_ort"] == utc("2026-12-17T04:45")


def test_gestrichene_reserve_ohne_anreise(coordinator):
    for code in ("RCX", "RPU", "SCX", "RB_RCU_SB", "RES_SB", "RE12_F7"):
        plan = [leg(code, None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T17:00", kategorie="standby")]
        assert coordinator(profil={"base_airport": "EDDF"})._umlaeufe(plan)[0]["bereitschaft"] == "zuhause", code


def test_kurzer_weg_wartet_beim_standby_zuhause(coordinator):
    # Wohnt in Frankfurt: 30 min Weg, 90 min Meldezeit -> nur bei Abruf los
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"anfahrt_minuten": 30})
    u = k._umlaeufe(_plan())
    assert u[1]["bereitschaft"] == "zuhause" and u[1]["vor_ort"] is None


def test_langer_weg_faehrt_zum_standby(coordinator):
    # Wohnt in Koeln: 120 min Weg reichen nicht -> vorher losfahren
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"anfahrt_minuten": 120})
    assert k._umlaeufe(_plan())[1]["vor_ort"] == utc("2026-12-19T05:30")


def test_auswahl_vor_der_reserve(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    u = k._umlaeufe(_plan())
    aktuell, naechster, anreise, reserve = k._auswahl(u, utc("2026-12-16T12:00"))
    assert naechster["code"] == "REP"            # sichtbar als naechster Dienst
    assert anreise["code"] == "SB_S_LR_FF"       # losfahren erst zum Standby
    assert aktuell is None and reserve is None


def test_waehrend_reserve_nicht_im_dienst(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    aktuell, naechster, anreise, reserve = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-17T10:00"))
    assert aktuell is None
    assert reserve["code"] == "REP"
    assert anreise["code"] == "SB_S_LR_FF"


def test_standby_begonnen_aber_noch_nicht_vor_ort(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    aktuell, _, anreise, _ = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-19T04:30"))
    assert aktuell is anreise                     # Anreise laeuft noch
    aktuell, _, anreise, _ = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-19T06:00"))
    assert aktuell["code"] == "SB_S_LR_FF" and anreise["flugnummern"] == ["LH400", "LH401"]
