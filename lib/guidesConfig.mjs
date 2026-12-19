/**
 * Registry of SEO parking guides for Glasgow Parking Map.
 *
 * Each guide pairs written parking info & FAQs with a live data query
 * (`dataKind`) that is rendered server-side from Glasgow City Council Open Data,
 * GlasgowGIS, and other upstream layers so listings stay up to date.
 */

export const GUIDES = [
  // Core Parking Types
  {
    slug: 'parking-outside-lez',
    category: 'parking-type',
    eyebrow: 'LEZ Guide',
    title: 'Parking Outside the Glasgow LEZ',
    shortTitle: 'Outside the Glasgow LEZ',
    metaTitle: 'Parking Outside the Glasgow LEZ | Car Parks & Park & Ride',
    metaDescription:
      'Find car parks outside the Glasgow Low Emission Zone (LEZ) boundary, including Dundasvale, Duke Street, SECC / OVO Hydro, Kelvingrove, and Subway Park & Ride sites.',
    lead: 'Driving a non-LEZ-compliant car into Glasgow? Here is an up-to-date list of car parks outside the Glasgow City Centre Low Emission Zone boundary, ordered by distance from George Square.',
    mapCta: {
      label: 'View the LEZ boundary on the map',
      href: '/?layers=council-car-parks,private-car-parks,park-and-ride,lez-zone&lat=55.8627&lng=-4.2588&z=13.5',
    },
    dataKind: 'outside-lez',
    tableTitle: 'Car Parks Outside the Glasgow LEZ',
    tableSubtitle:
      'Checked against the Glasgow City Council LEZ boundary and sorted by distance from George Square.',
    sections: [
      {
        heading: 'Where the Glasgow LEZ applies',
        paragraphs: [
          'The Glasgow Low Emission Zone covers the city centre, roughly bounded by the M8 to the north and west, the River Clyde to the south, and Saltmarket / High Street to the east. The M8 itself is not inside the zone, so you can still use motorway junctions to reach outer car parks without getting fined.',
          'The LEZ runs 24/7, including bank holidays. If your car does not meet the emission rules (generally Euro 4 petrol or Euro 6 diesel, unless you have a registered Blue Badge exemption), parking just outside the boundary and walking or getting the Subway in is usually the easiest option.',
        ],
      },
      {
        heading: 'Handy spots just outside the zone',
        paragraphs: [
          'On the north side, Dundasvale (Cowcaddens) sits just outside the LEZ and is a short walk from Sauchiehall Street and Cowcaddens Subway. On the east side, Duke Street (Collegelands) is close to Merchant City, High Street, and Strathclyde University.',
          'If you would rather avoid city centre traffic altogether, the Subway Park & Ride car parks at Shields Road, Bridge Street, and Kelvinbridge are all outside the LEZ and get you into Buchanan Street or St Enoch in a few minutes.',
        ],
        mapLink: {
          label: 'View Park & Ride sites outside the LEZ on the map',
          href: '/?layers=park-and-ride,lez-zone&lat=55.8627&lng=-4.2588&z=12.8',
        },
      },
    ],
    faqs: [
      {
        question: 'Is the M8 motorway inside the Glasgow LEZ?',
        answer:
          'No. The M8 runs along the north and west edge of the zone, so staying on the motorway does not put you in the LEZ. Just watch out for city centre off-ramps, as some drop you straight onto LEZ streets.',
      },
      {
        question: 'Are Blue Badge holders exempt from the Glasgow LEZ?',
        answer:
          'Yes, Blue Badge holders can get an exemption, but you need to register your vehicle beforehand on the Low Emission Zones Scotland website.',
      },
      {
        question: 'How does this list know which car parks are outside the LEZ?',
        answer:
          'Each car park location is checked automatically against the official Glasgow City Council LEZ boundary map. Still, always keep an eye on approach roads and street signs when driving in, as a few car parks sit right on the border.',
      },
    ],
    relatedSlugs: ['park-and-ride', 'city-centre-multi-storey', 'ovo-hydro-sec'],
  },
  {
    slug: 'park-and-ride',
    category: 'parking-type',
    eyebrow: 'Commuter & Visitor Guide',
    title: 'Glasgow Park & Ride Car Parks',
    shortTitle: 'Glasgow Park & Ride',
    metaTitle: 'Glasgow Park & Ride Car Parks | Subway & Rail Sites Map',
    metaDescription:
      'List of Glasgow Subway and rail Park & Ride sites across Greater Glasgow. Skip city centre traffic and the LEZ with easy public transport links.',
    lead: 'Park & Ride sites let you leave your car at a Glasgow Subway or ScotRail station and get the train into town - handy if you want to skip city centre traffic, high parking charges, and the Low Emission Zone.',
    mapCta: {
      label: 'View all Park & Ride sites on the map',
      href: '/?layers=park-and-ride,lez-zone&lat=55.8627&lng=-4.2588&z=12.5',
    },
    dataKind: 'park-and-ride',
    tableTitle: 'Current Glasgow Park & Ride Sites',
    tableSubtitle:
      'Pulled from GlasgowGIS Transport Strategy data, covering Subway and suburban rail Park & Ride car parks.',
    sections: [
      {
        heading: 'Subway Park & Ride (SPT)',
        paragraphs: [
          'SPT runs three Subway Park & Ride car parks: Shields Road (Southside, right off the M8/M77), Bridge Street (just south of the Clyde), and Kelvinbridge (West End). All three are outside the LEZ and do combined parking and return Subway tickets.',
          'Shields Road is the biggest of the three and is usually the easiest if you are coming in from the south or west via the M8 or M77.',
        ],
      },
      {
        heading: 'Suburban rail Park & Ride',
        paragraphs: [
          'Plenty of ScotRail stations around Greater Glasgow also have commuter car parks with regular trains into Glasgow Central and Queen Street. They can fill up quickly on weekday mornings (often before 8:30am), so it is worth having a backup station on the same line.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Are Glasgow Subway Park & Ride car parks outside the LEZ?',
        answer:
          'Yes. Shields Road, Bridge Street, and Kelvinbridge are all outside the Glasgow Low Emission Zone.',
      },
      {
        question: 'Can I use Park & Ride for gigs at the OVO Hydro or matches at Hampden?',
        answer:
          'Yes - Subway Park & Ride works well for town and the West End, and rail Park & Ride stations on the Cathcart Circle or Argyle Line can save a lot of hassle for events. Just check the last train or Subway time before you go.',
      },
    ],
    relatedSlugs: ['parking-outside-lez', 'city-centre-multi-storey', 'glasgow-central-queen-street'],
  },
  {
    slug: 'blue-badge-parking',
    category: 'parking-type',
    eyebrow: 'Accessible Parking',
    title: 'Blue Badge & Accessible Parking in Glasgow',
    shortTitle: 'Blue Badge Parking',
    metaTitle: 'Blue Badge & Accessible Parking in Glasgow | Car Parks & Bays',
    metaDescription:
      'Find Glasgow car parks with Blue Badge bays and view on-street accessible parking spaces across Glasgow city centre and Greater Glasgow.',
    lead: 'Here are the Glasgow car parks with listed Blue Badge spaces, plus a quick guide to finding on-street accessible bays on the map.',
    mapCta: {
      label: 'Show all Blue Badge bays & car parks on the map',
      href: '/?layers=council-car-parks,private-car-parks,disabled-bays&lat=55.8627&lng=-4.2588&z=14',
    },
    dataKind: 'blue-badge',
    tableTitle: 'Glasgow Car Parks with Blue Badge Spaces',
    tableSubtitle:
      'Car parks with published Blue Badge bay counts from Glasgow City Council and GlasgowGIS, sorted by number of bays.',
    sections: [
      {
        heading: 'On-street Blue Badge bays vs. car parks',
        paragraphs: [
          'As well as the car parks listed above, there are hundreds of on-street Blue Badge bays around the city centre and wider Glasgow. Turn on the "All Blue Badge Parking" layer on the map to see official GlasgowGIS city centre bays alongside community-mapped OpenStreetMap bays across Greater Glasgow.',
          'When that layer is switched on, any car park with Blue Badge spaces stays highlighted on the map so you can compare on-street bays and multi-storeys together.',
        ],
        mapLink: {
          label: 'Open map with All Blue Badge Parking enabled',
          href: '/?layers=disabled-bays&lat=55.8627&lng=-4.2588&z=14',
        },
      },
      {
        heading: 'Parking rules & LEZ exemptions',
        paragraphs: [
          'Blue Badge rules vary depending on whether you are in a council on-street bay, a council car park, or a private multi-storey like NCP, Q-Park, or a shopping centre. Always check local signs or the operator website to see if parking is free and whether you need to validate your ticket.',
          'If your car is not LEZ-compliant and you hold a Blue Badge, you can register for a free LEZ exemption in advance via Low Emission Zones Scotland.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Does the map show individual on-street Blue Badge bays?',
        answer:
          'Yes. Switch on the "All Blue Badge Parking" layer in the sidebar to see official city centre bays from GlasgowGIS plus community-mapped bays from OpenStreetMap.',
      },
      {
        question: 'Are all car parks with Blue Badge bays listed here?',
        answer:
          'This table only shows car parks where accessible bay counts are included in the council/GlasgowGIS data. Some smaller surface car parks or private sites may still have accessible spaces even if the count is not listed.',
      },
    ],
    relatedSlugs: ['city-centre-multi-storey', 'glasgow-royal-infirmary', 'parking-outside-lez'],
  },
  {
    slug: 'ev-charging-parking',
    category: 'parking-type',
    eyebrow: 'Electric Vehicles',
    title: 'EV Charging & Electric Vehicle Parking in Glasgow',
    shortTitle: 'EV Charging & Parking',
    metaTitle: 'EV Charging Car Parks in Glasgow | Public Chargers & EV Bays',
    metaDescription:
      'Find Glasgow car parks with EV charging bays and browse public rapid, ultra-rapid, and fast EV charging stations across Greater Glasgow.',
    lead: 'Need to charge while you park in Glasgow? Below are the car parks with listed EV bays, plus a link to the map with public EV chargers turned on.',
    mapCta: {
      label: 'View all EV chargers & EV car parks on the map',
      href: '/?layers=council-car-parks,private-car-parks,ev-chargers&lat=55.8627&lng=-4.2588&z=13.5',
    },
    dataKind: 'ev-charging',
    tableTitle: 'Glasgow Car Parks with EV Charging Bays',
    tableSubtitle:
      'Car parks with published EV bay counts from Glasgow City Council and GlasgowGIS, sorted by number of EV spaces.',
    sections: [
      {
        heading: 'Finding rapid & on-street EV chargers',
        paragraphs: [
          'Outside of multi-storey car parks, there are public EV chargers at supermarkets, retail parks, petrol stations, and on-street bays across Glasgow (including ChargePlace Scotland and private rapid hubs).',
          'Open the map with the "EV Charging Stations" layer turned on to see public chargers from Open Charge Map, colour-coded by speed: 100kW+ ultra-rapid, 43-99kW rapid, and fast/slow chargers.',
        ],
        mapLink: {
          label: 'Open map with EV Charging Stations enabled',
          href: '/?layers=ev-chargers&lat=55.8627&lng=-4.2588&z=13.2',
        },
      },
      {
        heading: 'EV parking & Glasgow LEZ',
        paragraphs: [
          'Fully electric cars are automatically compliant with the Glasgow LEZ, so you can drive into any city centre car park without worrying about charges or registration.',
          'Keep in mind that in most council and private car parks you still have to pay normal parking fees while charging, and some bays charge overstay fees if you stay plugged in too long.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Are electric cars exempt from the Glasgow LEZ?',
        answer:
          'Yes. Fully electric vehicles have zero tailpipe emissions and meet Glasgow LEZ rules automatically - no registration needed.',
      },
      {
        question: 'Where does the EV charger speed and connector data come from?',
        answer:
          'Public charger locations, connector types, and kW ratings come from Open Charge Map (CC BY 4.0). Check the network app (like ChargePlace Scotland, Zapmap, or the operator app) for live availability.',
      },
    ],
    relatedSlugs: ['city-centre-multi-storey', 'council-car-parks', 'west-end-kelvingrove'],
  },
  {
    slug: 'city-centre-multi-storey',
    category: 'parking-type',
    eyebrow: 'City Centre Guide',
    title: 'Glasgow City Centre Multi-Storey Car Parks',
    shortTitle: 'City Centre Multi-Storeys',
    metaTitle: 'Glasgow City Centre Multi-Storey Car Parks | Spaces & Map',
    metaDescription:
      'Compare Glasgow city centre multi-storey car parks - including Buchanan Galleries, St Enoch, Concert Square, Cambridge Street, Q-Park, and NCP - with capacity and LEZ status.',
    lead: 'A list of Glasgow\'s main city centre multi-storey car parks, combining Glasgow City Council sites with private operators like NCP, Q-Park, Buchanan Galleries, and St Enoch Shopping Centre.',
    mapCta: {
      label: 'Compare city centre car parks on the map',
      href: '/?layers=council-car-parks,private-car-parks,lez-zone&lat=55.8615&lng=-4.2545&z=14.5',
    },
    dataKind: 'city-centre-mscp',
    tableTitle: 'City Centre Multi-Storey Car Parks',
    tableSubtitle:
      'Combined from Glasgow City Council and GlasgowGIS data, sorted by total spaces.',
    sections: [
      {
        heading: 'Council vs. private multi-storeys',
        paragraphs: [
          'Glasgow city centre has a mix of council multi-storeys (like Concert Square, Cambridge Street, Dundasvale, and Duke Street) and big private or shopping centre car parks (including Buchanan Galleries, St Enoch, Q-Park on Jamaica Street / Waterloo Street / Sauchiehall Street, and NCP on Mitchell Street / King Street / Oswald Street).',
          'Shopping centre car parks like Buchanan Galleries and St Enoch are often good for evening or shopping flat rates, while council multi-storeys on the edge of town (like Dundasvale and Duke Street) are handy if you want to stay outside the LEZ.',
        ],
      },
      {
        heading: 'Opening hours & height limits',
        paragraphs: [
          'Not every city centre multi-storey is open 24 hours - some shopping centre car parks lock up overnight after shops or cinemas close. If you are leaving a car overnight or driving a taller van or SUV, check the operator website for height limits and closing times first.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Which city centre multi-storey car parks are outside the LEZ?',
        answer:
          'Dundasvale (Cowcaddens) and Duke Street (Collegelands) are two of the closest multi-storey car parks outside the Glasgow LEZ. Look for the green "Outside LEZ" badge in the table above.',
      },
      {
        question: 'Which car park is best for Buchanan Street shopping?',
        answer:
          'Buchanan Galleries is right at the top of Buchanan Street, Concert Square is a couple of minutes north near the Royal Concert Hall, and St Enoch Shopping Centre is right at the bottom.',
      },
    ],
    relatedSlugs: ['parking-outside-lez', 'council-car-parks', 'glasgow-central-queen-street'],
  },
  {
    slug: 'council-car-parks',
    category: 'parking-type',
    eyebrow: 'Council Parking',
    title: 'Glasgow City Council Car Parks',
    shortTitle: 'Council Car Parks',
    metaTitle: 'Glasgow City Council Car Parks | Full List, Postcodes & Map',
    metaDescription:
      'Up-to-date list of Glasgow City Council surface and multi-storey car parks across the city centre, West End, and outer neighbourhoods.',
    lead: 'Every public car park listed in Glasgow City Council\'s Open Data catalogue - covering both barrier multi-storeys and pay & display surface car parks across the city.',
    mapCta: {
      label: 'View all council car parks on the map',
      href: '/?layers=council-car-parks&lat=55.8627&lng=-4.2588&z=13.2',
    },
    dataKind: 'council-car-parks',
    tableTitle: 'All Glasgow City Council Car Parks',
    tableSubtitle:
      'Loaded from Glasgow City Council Open Data, with extra capacity and postcode info from GlasgowGIS where available.',
    sections: [
      {
        heading: 'How Glasgow City Council car parks work',
        paragraphs: [
          'Glasgow City Council runs a mix of barrier multi-storey car parks (mostly in and around the city centre) and surface pay & display car parks (in the West End, near museums and parks, and in local town centres).',
          'Most council pay & display sites take RingGo as well as card or coin machines, while multi-storeys use pay-on-foot or contactless barriers. Click any car park on the map to open the official Glasgow City Council tariff page where one is listed.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Where does the council car park list come from?',
        answer:
          'It comes directly from Glasgow City Council\'s Open Data ArcGIS feed (Open Government Licence v3.0), topped up with city centre space counts from GlasgowGIS.',
      },
      {
        question: 'Are on-street pay & display meters included here?',
        answer:
          'No - this table is off-street council car parks only. To see over 900 on-street pay & display meters and their parking zone names, turn on the "Parking Meters" layer on the map.',
      },
    ],
    relatedSlugs: ['city-centre-multi-storey', 'west-end-kelvingrove', 'parking-outside-lez'],
  },

  // Top Destinations
  {
    slug: 'ovo-hydro-sec',
    category: 'destination',
    eyebrow: 'Destination Guide',
    title: 'Parking near OVO Hydro & SEC',
    shortTitle: 'OVO Hydro & SEC',
    metaTitle: 'Parking near OVO Hydro & SEC Glasgow | Car Parks & LEZ Info',
    metaDescription:
      'Find the closest car parks to the OVO Hydro, SEC Armadillo, and Scottish Event Campus in Finnieston, Glasgow - all outside the LEZ, plus Subway & rail options.',
    lead: 'Heading to a gig, show, or exhibition at the OVO Hydro or SEC? Here are the closest car parks to the Scottish Event Campus in Finnieston, with distances and LEZ status.',
    mapCta: {
      label: 'Open map centred on OVO Hydro & SEC',
      href: '/?landmark=sec-hydro&layers=council-car-parks,private-car-parks,park-and-ride,lez-zone',
    },
    dataKind: 'destination',
    destination: {
      name: 'OVO Hydro & SEC',
      coordinates: [-4.2855, 55.8601],
      radiusMeters: 2200,
      maxResults: 12,
    },
    tableTitle: 'Nearest Car Parks to OVO Hydro & SEC',
    tableSubtitle:
      'Sorted by straight-line distance from the Scottish Event Campus (SEC / OVO Hydro).',
    sections: [
      {
        heading: 'Getting in & out on gig nights',
        paragraphs: [
          'The official SEC multi-storey car park is right next to the OVO Hydro and Armadillo and sits outside the Glasgow LEZ. Just bear in mind that on sold-out nights, getting out of the multi-storey onto the Clydeside Expressway can easily take 30-45 minutes.',
          'If you want a quicker exit, it is worth parking a bit further away - for example across the river near the Science Centre / Pacific Quay (check event-night closing times), around Finnieston / Kelvingrove, or using a ScotRail Park & Ride station on the Argyle Line to Exhibition Centre station (which has a covered walkway straight to the SEC).',
        ],
      },
      {
        heading: 'LEZ reminder for OVO Hydro visitors',
        paragraphs: [
          'The OVO Hydro, SEC, and Finnieston are all west of the M8 and outside the Glasgow Low Emission Zone. Coming off the M8 onto the Clydeside Expressway (A814) keeps you completely outside the zone.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Is the OVO Hydro inside the Glasgow LEZ?',
        answer:
          'No. The OVO Hydro, SEC Campus, and the official SEC multi-storey car park are all outside the Glasgow Low Emission Zone.',
      },
      {
        question: 'What is the easiest alternative to driving right up to the Hydro?',
        answer:
          'Exhibition Centre station is on the ScotRail Argyle Line with regular trains from Glasgow Central Low Level and west/east suburbs. You can also park at Shields Road Subway Park & Ride and walk across Bell\'s Bridge or hop into town.',
      },
    ],
    relatedSlugs: ['parking-outside-lez', 'west-end-kelvingrove', 'park-and-ride'],
  },
  {
    slug: 'glasgow-central-queen-street',
    category: 'destination',
    eyebrow: 'Destination Guide',
    title: 'Parking near Glasgow Central & Queen Street Station',
    shortTitle: 'Central & Queen St Stations',
    metaTitle: 'Parking near Glasgow Central & Queen Street Station | Car Parks',
    metaDescription:
      'Find the nearest multi-storey and council car parks to Glasgow Central Station and Glasgow Queen Street Station, with capacity and LEZ badges.',
    lead: 'Dropping someone off, picking up, or catching a train from Glasgow Central or Queen Street? Here are the closest car parks to both stations.',
    mapCta: {
      label: 'Open map centred on Central & Queen Street',
      href: '/?layers=council-car-parks,private-car-parks,lez-zone&lat=55.8607&lng=-4.2546&z=15',
    },
    dataKind: 'destination',
    destination: {
      name: 'Glasgow Central & Queen Street',
      coordinates: [-4.2546, 55.8607],
      radiusMeters: 1200,
      maxResults: 14,
    },
    tableTitle: 'Nearest Car Parks to Glasgow Central & Queen Street',
    tableSubtitle:
      'Sorted by distance from the midpoint between Glasgow Central and Queen Street Station.',
    sections: [
      {
        heading: 'Closest car parks for Glasgow Central',
        paragraphs: [
          'For Glasgow Central, the nearest multi-storeys are NCP Oswald Street (right beside the west side of the station), Q-Park Jamaica Street, Q-Park Waterloo Street, and NCP Mitchell Street. St Enoch Shopping Centre is also about a 5-minute walk.',
        ],
      },
      {
        heading: 'Closest car parks for Queen Street Station',
        paragraphs: [
          'For Queen Street and George Square, Buchanan Galleries, Concert Square, and NCP George Street / Montrose Street are the closest options. Both stations are inside the Glasgow LEZ - if your car is not LEZ-compliant, Dundasvale or Duke Street are the closest outside-LEZ car parks within walking distance.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Are Glasgow Central and Queen Street inside the LEZ?',
        answer:
          'Yes. Both stations and the car parks right beside them are inside the Glasgow Low Emission Zone. If your car is not compliant, try a suburban rail Park & Ride station or park at Dundasvale or Duke Street just outside the zone.',
      },
      {
        question: 'Can I park for multiple days near the stations?',
        answer:
          'Most private multi-storeys near Central and Queen Street (NCP, Q-Park) do 24-hour and multi-day stays, and pre-booking online is usually a lot cheaper than paying on the day.',
      },
    ],
    relatedSlugs: ['city-centre-multi-storey', 'parking-outside-lez', 'park-and-ride'],
  },
  {
    slug: 'west-end-kelvingrove',
    category: 'destination',
    eyebrow: 'Destination Guide',
    title: 'Parking near Kelvingrove Museum & Glasgow West End',
    shortTitle: 'West End & Kelvingrove',
    metaTitle: 'Parking near Kelvingrove Museum & Glasgow West End | Car Parks',
    metaDescription:
      'Find car parks near Kelvingrove Art Gallery & Museum, Byres Road, Ashton Lane, and the University of Glasgow - all outside the Glasgow LEZ.',
    lead: 'Heading to Kelvingrove Museum, the University of Glasgow, or Byres Road? Here are the closest council car parks, West End Park & Ride spots, and on-street parking tips.',
    mapCta: {
      label: 'Open map centred on Kelvingrove & West End',
      href: '/?landmark=kelvingrove&layers=council-car-parks,private-car-parks,park-and-ride,parking-meters',
    },
    dataKind: 'destination',
    destination: {
      name: 'Kelvingrove Museum & West End',
      coordinates: [-4.2906, 55.8686],
      radiusMeters: 2200,
      maxResults: 9,
    },
    tableTitle: 'Nearest Car Parks to Kelvingrove & West End',
    tableSubtitle:
      'Sorted by distance from Kelvingrove Art Gallery & Museum. All West End car parks are outside the LEZ.',
    sections: [
      {
        heading: 'Parking for Kelvingrove Museum & Park',
        paragraphs: [
          'Kelvingrove Museum has a council pay & display car park right behind the building (off Argyle Street / Kelvin Way), with Bunhouse Road and Riverside Museum nearby too. At weekends and during school holidays the museum car park fills up fast - getting there before 11am usually helps.',
        ],
      },
      {
        heading: 'Byres Road, Ashton Lane & University of Glasgow',
        paragraphs: [
          'Off-street car parks around Byres Road and Hillhead are fairly limited, and most side streets are permit or pay & display zones. You can turn on the "Parking Meters" layer on the map to check on-street zones, or park at Kelvinbridge Subway Park & Ride and walk 10 minutes up Great Western Road (or take the Subway one stop to Hillhead).',
        ],
        mapLink: {
          label: 'Open West End map with Parking Meters & Park & Ride',
          href: '/?landmark=kelvingrove&layers=parking-meters,park-and-ride',
        },
      },
    ],
    faqs: [
      {
        question: 'Is Kelvingrove Museum or Byres Road inside the Glasgow LEZ?',
        answer:
          'No. The whole West End - including Kelvingrove Museum, the University of Glasgow, Byres Road, and the Botanic Gardens - is outside the Glasgow Low Emission Zone.',
      },
      {
        question: 'Is there a Subway Park & Ride in the West End?',
        answer:
          'Yes. Kelvinbridge Subway Park & Ride is just off Great Western Road, a short walk from Kelvingrove Park and one Subway stop from Hillhead and Byres Road.',
      },
    ],
    relatedSlugs: ['ovo-hydro-sec', 'park-and-ride', 'council-car-parks'],
  },
  {
    slug: 'glasgow-royal-infirmary',
    category: 'destination',
    eyebrow: 'Destination Guide',
    title: 'Parking near Glasgow Royal Infirmary',
    shortTitle: 'Glasgow Royal Infirmary',
    metaTitle: 'Parking near Glasgow Royal Infirmary | Car Parks & LEZ Info',
    metaDescription:
      'Find car parks near Glasgow Royal Infirmary (Castle Street / Wishart Street), including the hospital multi-storey, nearby alternatives, and LEZ approach tips.',
    lead: 'Visiting Glasgow Royal Infirmary? Here are the closest car parks to the hospital on the east edge of the city centre, including the on-site multi-storey, nearby backup options, and LEZ status.',
    mapCta: {
      label: 'Open map centred on Glasgow Royal Infirmary',
      href: '/?landmark=royal-infirmary&layers=council-car-parks,private-car-parks,disabled-bays,lez-zone',
    },
    dataKind: 'destination',
    destination: {
      name: 'Glasgow Royal Infirmary',
      coordinates: [-4.2356, 55.8646],
      radiusMeters: 2000,
      maxResults: 5,
    },
    tableTitle: 'Nearest Car Parks to Glasgow Royal Infirmary',
    tableSubtitle:
      'Sorted by distance from Glasgow Royal Infirmary (Castle Street / Wishart Street).',
    sections: [
      {
        heading: 'Hospital multi-storey & nearby backups',
        paragraphs: [
          'Glasgow Royal Infirmary has its own multi-storey car park on Wishart Street right beside Glasgow Cathedral. NHS Greater Glasgow and Clyde hospital car parks are generally free for patients and visitors, though some decks have maximum stay limits - always check the signs when you arrive.',
          'The hospital car park tends to be busiest between 9:30am and 2:30pm on weekdays, so leave extra time before clinic appointments. If it is full, Duke Street (Collegelands) is a straightforward nearby backup.',
        ],
      },
      {
        heading: 'Approaching without entering the Glasgow LEZ',
        paragraphs: [
          'Glasgow Royal Infirmary and Duke Street both sit just outside the eastern edge of the Glasgow Low Emission Zone (east of High Street / Castle Street). Coming in from the east or off M8 Junction 15 keeps you outside the zone, but streets immediately west of High Street are inside the LEZ - follow the signs carefully.',
        ],
        mapLink: {
          label: 'View the LEZ boundary around Glasgow Royal Infirmary',
          href: '/?landmark=royal-infirmary&layers=council-car-parks,private-car-parks,lez-zone',
        },
      },
    ],
    faqs: [
      {
        question: 'Is Glasgow Royal Infirmary inside the Glasgow LEZ?',
        answer:
          'No - Glasgow Royal Infirmary is just outside the eastern edge of the LEZ (east of High Street / Castle Street). Streets just west of High Street are inside the zone though, so keep an eye on the signs.',
      },
      {
        question: 'Where is the main entrance to the Royal Infirmary car park?',
        answer:
          'The hospital multi-storey car park is accessed via Wishart Street / Alexandra Parade on the east side of the hospital campus, just behind Glasgow Cathedral.',
      },
    ],
    relatedSlugs: ['blue-badge-parking', 'parking-outside-lez', 'council-car-parks'],
  },
];

export const GUIDE_BY_SLUG = Object.fromEntries(GUIDES.map((g) => [g.slug, g]));
