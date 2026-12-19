import pathlib

import sheet

SAMPLE = pathlib.Path(__file__).resolve().parent.parent / "samples" / "nice_list.csv"


def test_sample_list_finds_people_and_sections():
    data = sheet.read_file(SAMPLE.read_bytes(), SAMPLE.name)
    names = [p["fields"]["Informal Name"] for p in data["people"]]
    assert "Santa Claus" in names
    assert "The Kringle Family" not in names
    assert data["people"][0]["section"] == "The Kringle Family"
    assert "Christmas Card" in data["flag_columns"]
    assert data["mapping"]["address"] == "Address"
    assert data["mapping"]["zip"] == "Zip"


def test_people_without_address_are_kept_but_flagged():
    data = sheet.read_file(SAMPLE.read_bytes(), SAMPLE.name)
    missing = [p for p in data["people"] if p["fields"]["Informal Name"] == "The Missing Address"]
    assert len(missing) == 1
    assert missing[0]["has_address"] is False


def test_truthy_flag_values():
    assert sheet.truthy("yes") is True
    assert sheet.truthy("YES") is True
    assert sheet.truthy("1") is True
    assert sheet.truthy("x") is True
    assert sheet.truthy("") is False
    assert sheet.truthy("no") is False
    assert sheet.truthy("0") is False


def test_zip_leading_zeros_are_restored():
    person = {
        "fields": {
            "Informal Name": "Pat Doe",
            "Address": "1 Main St",
            "City": "Boston",
            "State": "MA",
            "Zip": "2134",
        }
    }
    mapping = {"address": "Address", "city": "City", "state": "State", "zip": "Zip"}
    name, lines = sheet.address_lines(person, mapping, "Informal Name")
    assert name == "Pat Doe"
    assert lines[-1] == "Boston, MA 02134"


def test_non_us_country_is_kept():
    person = {
        "fields": {
            "Name": "Noel Pine",
            "Address": "77 Evergreen Ave",
            "City": "Holly",
            "State": "",
            "Zip": "A1B 2C3",
            "Country": "Canada",
        }
    }
    mapping = {"address": "Address", "city": "City", "state": "State", "zip": "Zip", "country": "Country"}
    _, lines = sheet.address_lines(person, mapping, "Name")
    assert lines[-1] == "Canada"


def test_csv_without_utf8_bom_still_reads():
    raw = "Name,Address,City\nAda Lovelace,1 Engine Way,London\n"
    data = sheet.read_file(raw.encode("utf-8"), "list.csv")
    assert data["people"][0]["fields"]["Name"] == "Ada Lovelace"
