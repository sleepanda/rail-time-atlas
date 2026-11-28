"""Build the atlas timetable from a Chinese Railway GTFS release ZIP."""

import argparse
import csv
import io
import json
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from zipfile import ZipFile

TRAIN_NUMBER = re.compile(r"[GDC]\d+(?:/[GDC]?\d+)*")
REPO = "https://github.com/wensimehrp/chinese-railway-gtfs"
DAY = 1440


def records(archive, name):
    with archive.open(f"{name}.txt") as raw, io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as text:
        yield from csv.DictReader(text)


def day_number(value):
    return date.fromisoformat(value).toordinal() - date(1970, 1, 1).toordinal()


def minutes(value):
    hour, minute, second = (int(part) for part in value.split(":"))
    if not (hour >= 0 and 0 <= minute < 60 and second == 0):
        raise ValueError(f"Unexpected time in the minute-resolution feed: {value}")
    return hour * 60 + minute


def normalize_times(stop_times, stop_ids):
    result = []
    previous = -1
    corrections = 0
    for index, (_, stop, arrival, departure) in enumerate(sorted(stop_times)):
        if index == len(stop_times) - 1:
            departure = arrival
        # A stop just before midnight can have the departure day's offset
        # applied to its arrival by the publisher. Preserve its clock time.
        if arrival > departure and previous <= arrival - DAY <= departure and departure - (arrival - DAY) <= 60:
            arrival -= DAY
            corrections += 1
        if arrival < previous or departure < arrival:
            raise ValueError(f"Out-of-order railway stop times at {stop}")
        result.append([stop_ids[stop], arrival, departure])
        previous = departure
    if len(result) < 2:
        raise ValueError("A trip needs at least two stops")
    return result, corrections


def compile_feed(archive, source, land):
    feed_info = next(records(archive, "feed_info"))
    trains = {
        row["trip_id"]: (row["trip_short_name"], row["service_id"])
        for row in records(archive, "trips")
        if TRAIN_NUMBER.fullmatch(row["trip_short_name"])
    }
    if not trains:
        raise ValueError("No G, D, or C trains in the feed")
    dates_by_service = defaultdict(set)
    for row in records(archive, "calendar_dates"):
        if row["exception_type"] != "1":
            raise ValueError("Unexpected calendar exception in this feed")
        dates_by_service[row["service_id"]].add(day_number(row["date"]))

    times_by_train = defaultdict(list)
    used_stations = set()
    for row in records(archive, "stop_times"):
        if row["trip_id"] in trains:
            stop = row["stop_id"]
            times_by_train[row["trip_id"]].append((
                int(row["stop_sequence"]), stop, minutes(row["arrival_time"]), minutes(row["departure_time"])
            ))
            used_stations.add(stop)
    if set(trains) != set(times_by_train):
        raise ValueError("Some G/D/C trips are missing from stop_times.txt")

    pinyin = {
        row["record_id"]: row["translation"] for row in records(archive, "translations")
        if row["table_name"] == "stops" and row["field_name"] == "stop_name" and row["language"] == "zh-Latn-pinyin"
    }
    stop_ids = {}
    station_by_location = {}
    stations = []
    for row in records(archive, "stops"):
        code = row["stop_id"]
        if code in used_stations:
            longitude, latitude = float(row["stop_lon"]), float(row["stop_lat"])
            if not (-180 <= longitude <= 180 and -85 <= latitude <= 85):
                raise ValueError(f"Invalid station coordinates for {code}")
            name = row["stop_name"]
            location = (name, longitude, latitude)
            if location not in station_by_location:
                station_by_location[location] = len(stations)
                stations.append([name, round(longitude, 5), round(latitude, 5), [], pinyin.get(code, "")])
            index = station_by_location[location]
            stations[index][3].append(code)
            stop_ids[code] = index
    if set(stop_ids) != used_stations:
        raise ValueError("Some G/D/C stops are missing from stops.txt")

    services = []
    service_index = {}
    trips = []
    corrections = 0
    for trip_id, (number, service_id) in trains.items():
        if service_id not in service_index:
            service_index[service_id] = len(services)
            service_dates = sorted(dates_by_service[service_id])
            if not service_dates:
                raise ValueError(f"No dates for {service_id}")
            services.append(service_dates)
        stops, repaired = normalize_times(times_by_train[trip_id], stop_ids)
        corrections += repaired
        trips.append([number, service_index[service_id], stops])

    all_days = {day for entry in services for day in entry}
    return {
        "stations": stations,
        "trips": trips,
        "land": land,
        "services": services,
        "feed": {
            "source": source,
            "version": date.fromisoformat(feed_info["feed_version"]).isoformat(),
            "first_day": min(all_days),
            "last_day": max(all_days),
            "date_corrections": corrections,
            "station_codes": len(stop_ids),
            "categories": dict(Counter(number[0] for number, _, _ in trips)),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--release", help="GitHub release tag used for attribution")
    parser.add_argument("--data", type=Path, default=Path("dist/data.js"))
    args = parser.parse_args()
    prefix = "const ATLAS_DATA = "
    old_data = args.data.read_text(encoding="utf-8").strip()
    land = json.loads(old_data.removeprefix(prefix).removesuffix(";"))["land"]
    source = f"{REPO}/releases/tag/{args.release}" if args.release else f"{REPO}/releases"
    with ZipFile(args.archive) as archive:
        dataset = compile_feed(archive, source, land)
    output = prefix + json.dumps(dataset, ensure_ascii=False, separators=(",", ":")) + ";\n"
    temporary = args.data.with_suffix(".js.tmp")
    temporary.write_text(output, encoding="utf-8")
    temporary.replace(args.data)
    print(json.dumps({
        "feed": dataset["feed"], "trips": len(dataset["trips"]), "stations": len(dataset["stations"])
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
