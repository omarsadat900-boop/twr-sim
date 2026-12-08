#!/bin/bash
# Rebuilds the tower's real-type aircraft models from FlightGear (GPL) sources cloned under /home/user/fg
set -e
O=${1:-/home/user/twr-sim/public/models3d}; T=/home/user/fgtools; F=/home/user/fg
cd $F/737NG && python3 $T/fg2glb.py $O/B738.glb . Models/738.xml 2048 "tex=737-800.png>$PWD/Models/Liveries-800/THY-800.png" "skip=pushback|cockpit" | tail -1
cd $F/A320-family && H=$PWD/Models/Liveries/A320-House.png && python3 $T/fg2glb.py $O/A320.glb . XMLs/A320.xml 2048 "skip=v2500|iae" "tex=A320-NWA.png>$H" "tex=NWA.png>$H" | tail -1
# B744: the 747-8i model (windows, full 18-wheel gear) stands in for the 747-400; the tower scales it to 747-400 length
cd $F/747-8i && python3 $T/fg2glb.py $O/B744.glb . Models/747-8i.xml 2048 "skip=Service|Fueltender|pushback" | tail -1
# A359: FlightGear A350XWB-900 (4-wheel bogies, real nose leg); the tower levels it on its gear
cd $F && python3 $T/fg2glb.py $O/A350.glb $F A350XWB/Models/A350XWB-900.xml 1024 "skip=Ground|Effects|Lights|flightdeck|Pushback|Goldhofert|EICAS" | tail -1
cd $F/A310 && python3 $T/fg2glb.py $O/A310.glb . Models/A310-308.xml 2048 "tex=HF.png>$PWD/Models/Liveries/TS00.png" | tail -1
cd $F/767-300 && python3 $T/fg2glb.py $O/B763.glb . Models/767-300.xml 2048 "skip=Operations|winglet|door" "tex=TFL.png>$PWD/Models/DAL.png" | tail -1
cd $F/Q400 && python3 $T/fg2glb.py $O/DH8D.glb . Models/q400.xml 2048 "skip=jacks|overhead|pedestal" "drop=propdisc|stair" | tail -1
cd $F/GulfstreamG550 && python3 $T/fg2glb.py $O/GLF5.glb . Models/GulfstreamG550.xml 2048 "skip=strobe|radio|gear-control" | tail -1
cd $F/c172p && python3 $T/fg2glb.py $O/C172.glb . Models/c172p.xml 2048 "skip=yoke|pedal|immat|canvas|label|interior|panel|pedestal" "drop=^Plane|Fast|Cover|^box|Seat|Firewall|Throttle|Mixture|Fuel|Switch|Trim|Carb|Pedestal|^panel|Panel|int_|intle|windlocket" | tail -1
cd $F/Citation-Bravo && python3 $T/fg2glb.py $O/BE40.glb . Models/Bravo.xml 2048 "drop=glow|Flash|Recog|nav|beacon|Wlight|interior" | tail -1
# ground service vehicles (FGMEMBERS/777 Models/Ground/Services, FGMEMBERS/767-300 Models/Operations); W = scratch folder for cut-out .ac files
W=/tmp/gse; mkdir -p $W; G=$F/777/Models/Ground/Services; Q=$F/767-300/Models/Operations
python3 $T/splitac.py $G/Fuel-Truck/Fuel_Truck_Short_VolvoFM.ac $W/fuel.ac fuel_truck,handle && python3 $T/ac2glb.py $O/gse_fuel.glb $G/Fuel-Truck 512 $W/fuel.ac | tail -1
python3 $T/splitac.py $G/Baggage/cargo_ramp_1.ac $W/belt.ac cargo_truck && python3 $T/ac2glb.py $O/gse_loader.glb $G/Baggage 512 $W/belt.ac | tail -1
python3 $T/splitac.py $G/Baggage/cargo_ramp_1.ac $W/cart.ac trolley1 && python3 $T/ac2glb.py $O/gse_cart.glb $G/Baggage 512 $W/cart.ac | tail -1
python3 $T/splitac.py $G/Baggage/cargo_ramp_1.ac $W/uld.ac trolley4 && python3 $T/ac2glb.py $O/gse_uld.glb $G/Baggage 512 $W/uld.ac | tail -1
python3 $T/clipac.py $Q/Baggage/chariot-ba.ac $W/tractor.ac -4.3 && python3 $T/ac2glb.py $O/gse_tractor.glb $Q/Baggage 512 $W/tractor.ac | tail -1
cd $F/777 && python3 $T/fg2glb.py $O/gse_catering.glb . Models/Ground/Services/Catering/Catering_Loader_Truck_VolvoFM_2R.xml 512 | tail -1
cd $F/767-300 && python3 $T/fg2glb.py $O/gse_stairs.glb . Models/Operations/Stairways/stairs.xml 512 | tail -1
