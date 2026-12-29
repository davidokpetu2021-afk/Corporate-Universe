// Work types for the DealRoom job board.
//
// Each company category has its own departments and its own catalogue of real
// jobs. A construction firm sees roofing, plumbing and blockwork jobs. A
// cleaning agency sees office deep cleaning and window cleaning jobs. The
// DealRoom builds a pool of about 100 jobs per work type in each 3-day window.

export interface WorkDepartment {
  name: string;
  salary: number;
}

export interface WorkJobTemplate {
  title: string;
  department: string;
  detail: string;
  baseCost: number;
  days: number;
  /** Staff needed for this job. Defaults to 1. */
  heads?: number;
}

export interface WorkTypeDef {
  /** Matches the business category id. */
  id: string;
  /** Short label used in the DealRoom filter. */
  label: string;
  departments: WorkDepartment[];
  jobs: WorkJobTemplate[];
}

export const WORK_TYPES: WorkTypeDef[] = [
  {
    id: "construction",
    label: "Construction",
    departments: [
      { name: "Roofing", salary: 170_000 },
      { name: "Plumbing", salary: 160_000 },
      { name: "Electrical", salary: 160_000 },
      { name: "Bricklaying", salary: 150_000 },
      { name: "Site works", salary: 170_000 },
    ],
    jobs: [
      { title: "Roofing repair for a three-bedroom bungalow", department: "Roofing", detail: "Replace damaged roofing sheets, fix the ridge cap and seal two leaking joints.", baseCost: 260_000, days: 5 },
      { title: "Leaking pipe replacement in a duplex", department: "Plumbing", detail: "Open the wall, replace the burst pipe run and restore the bathroom fittings.", baseCost: 180_000, days: 4 },
      { title: "Rewire of a two-storey office block", department: "Electrical", detail: "New cables, distribution board, sockets and light points for the whole office.", baseCost: 620_000, days: 9, heads: 2 },
      { title: "Blockwork for a perimeter fence", department: "Bricklaying", detail: "Lay 120 metres of block wall with pillars and a plaster finish.", baseCost: 420_000, days: 8, heads: 2 },
      { title: "Interior repaint for a bank branch", department: "Site works", detail: "Scrape, fill and repaint the banking hall, offices and corridors.", baseCost: 300_000, days: 6 },
      { title: "Foundation concrete pour for a shop", department: "Bricklaying", detail: "Excavate, set the formwork and pour the strip foundation for a retail unit.", baseCost: 480_000, days: 7, heads: 2 },
      { title: "Bathroom plumbing fit-out for a hotel wing", department: "Plumbing", detail: "Fit ten bathrooms with toilets, basins, showers and water lines.", baseCost: 560_000, days: 10, heads: 2 },
      { title: "Ceiling board and roofing sheet supply and fit", department: "Roofing", detail: "Replace the old ceiling boards and fit new roofing sheets on a school hall.", baseCost: 390_000, days: 7 },
      { title: "Tile laying for a lobby floor", department: "Site works", detail: "Level the floor and lay 90 square metres of ceramic tiles with skirting.", baseCost: 220_000, days: 5 },
      { title: "Security light installation around a warehouse", department: "Electrical", detail: "Install floodlights, sensors and an outdoor switch panel.", baseCost: 240_000, days: 4 },
      { title: "Wall crack repair in a school hall", department: "Site works", detail: "Cut out the cracks, fill, mesh and skim the affected walls.", baseCost: 140_000, days: 3 },
      { title: "Water tank stand and pipe connection", department: "Plumbing", detail: "Build the tank stand, fix the pump and connect the supply lines to the building.", baseCost: 210_000, days: 5 },
    ],
  },
  {
    id: "mining",
    label: "Mining",
    departments: [
      { name: "Drilling", salary: 190_000 },
      { name: "Haulage", salary: 170_000 },
      { name: "Processing", salary: 170_000 },
      { name: "Safety", salary: 180_000 },
    ],
    jobs: [
      { title: "Core drilling survey for a granite site", department: "Drilling", detail: "Run core samples across the site and log the rock depth for the client.", baseCost: 520_000, days: 8, heads: 2 },
      { title: "Haulage of granite to a plant", department: "Haulage", detail: "Move 400 tonnes of crushed granite from the quarry face to the processing plant.", baseCost: 430_000, days: 6 },
      { title: "Blasting safety cover for a quarry face", department: "Safety", detail: "Supervise the blast exclusion zone, warning signs and post-blast checks.", baseCost: 280_000, days: 4 },
      { title: "Crusher plant maintenance", department: "Processing", detail: "Replace worn jaw plates, grease the bearings and test the crusher line.", baseCost: 360_000, days: 5, heads: 2 },
      { title: "Ore sample testing run", department: "Processing", detail: "Collect samples from four points and prepare them for lab testing.", baseCost: 160_000, days: 4 },
      { title: "Quarry face survey and bench plan", department: "Drilling", detail: "Map the quarry face, mark new bench levels and update the site plan.", baseCost: 330_000, days: 6 },
      { title: "Site safety audit for a mine lease", department: "Safety", detail: "Check helmets, first aid, escape routes and record the findings.", baseCost: 190_000, days: 3 },
      { title: "Tipper haulage for a construction client", department: "Haulage", detail: "Deliver 60 loads of sharp sand and gravel to a building site.", baseCost: 380_000, days: 7 },
      { title: "Overburden removal for a new pit", department: "Drilling", detail: "Strip top soil and drill the first blast holes for the new pit.", baseCost: 640_000, days: 9, heads: 2 },
      { title: "Dewatering pump setup for a mining pit", department: "Safety", detail: "Install pumps and discharge lines to keep the pit floor dry.", baseCost: 250_000, days: 5 },
    ],
  },
  {
    id: "cleaning",
    label: "Cleaning agency",
    departments: [
      { name: "Office cleaning", salary: 140_000 },
      { name: "Deep cleaning", salary: 150_000 },
      { name: "Window cleaning", salary: 130_000 },
      { name: "Sanitation", salary: 150_000 },
    ],
    jobs: [
      { title: "Office deep cleaning for a bank hall", department: "Deep cleaning", detail: "Scrub floors, disinfect counters, clean vents and polish glass doors.", baseCost: 180_000, days: 3, heads: 2 },
      { title: "Daily office cleaning contract for a law firm", department: "Office cleaning", detail: "Morning mopping, bin runs, restroom cleaning and reception dusting for one month.", baseCost: 240_000, days: 7 },
      { title: "Window cleaning for a three-storey office", department: "Window cleaning", detail: "Wash all external and internal glass, frames and sills with a safety rope.", baseCost: 150_000, days: 3 },
      { title: "Post-construction site cleaning", department: "Deep cleaning", detail: "Remove paint splashes, cement dust and debris from a new building.", baseCost: 280_000, days: 5, heads: 2 },
      { title: "School classroom daily cleaning", department: "Office cleaning", detail: "Clean 18 classrooms, offices and walkways before morning assembly.", baseCost: 210_000, days: 6, heads: 2 },
      { title: "Septic and drain flushing", department: "Sanitation", detail: "Pump out the septic tank and flush the blocked drainage line.", baseCost: 170_000, days: 2 },
      { title: "Carpet shampoo for a hotel lounge", department: "Deep cleaning", detail: "Shampoo and vacuum the lounge, stair runners and six rooms.", baseCost: 200_000, days: 4 },
      { title: "Clinic disinfection and floor scrub", department: "Sanitation", detail: "Disinfect wards, scrub floors and dispose of clinical waste safely.", baseCost: 230_000, days: 4, heads: 2 },
      { title: "Restroom deep clean for a shopping plaza", department: "Deep cleaning", detail: "Descale toilets, sanitise sinks and refill consumables in six restrooms.", baseCost: 120_000, days: 2 },
      { title: "Estate refuse collection run", department: "Sanitation", detail: "Collect and dispose of household waste from 40 flats for one week.", baseCost: 160_000, days: 5 },
      { title: "Glass facade cleaning for a bank", department: "Window cleaning", detail: "Clean the front glass panels and entrance canopy.", baseCost: 190_000, days: 3, heads: 2 },
    ],
  },
  {
    id: "logistics",
    label: "Logistics",
    departments: [
      { name: "Dispatch", salary: 150_000 },
      { name: "Fleet", salary: 170_000 },
      { name: "Warehouse", salary: 140_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Freight dispatch for a retail chain", department: "Dispatch", detail: "Plan and run daily dispatches from the central store to five branches.", baseCost: 270_000, days: 6 },
      { title: "Pallet sorting at a warehouse", department: "Warehouse", detail: "Sort, scan and stack incoming pallets on the racking.", baseCost: 180_000, days: 4 },
      { title: "Last-mile parcel runs for an online store", department: "Dispatch", detail: "Deliver 300 parcels across the city with proof of delivery.", baseCost: 230_000, days: 5 },
      { title: "Van fleet servicing", department: "Fleet", detail: "Service six delivery vans: oil, filters, tyres and brakes.", baseCost: 340_000, days: 6, heads: 2 },
      { title: "Cold-chain delivery run", department: "Dispatch", detail: "Move chilled goods to eight stores in reefers with temperature logs.", baseCost: 310_000, days: 5 },
      { title: "Warehouse stock count", department: "Warehouse", detail: "Count and reconcile stock across 12 aisles and file the variance report.", baseCost: 130_000, days: 3 },
      { title: "Goods-in-transit paperwork cleanup", department: "Accounts", detail: "Reconcile waybills, claims and insurance papers for the quarter.", baseCost: 160_000, days: 4 },
      { title: "Night haulage run to a regional depot", department: "Fleet", detail: "Run two trucks overnight with drivers, fuel and security escort.", baseCost: 420_000, days: 6, heads: 2 },
      { title: "Route plan for twelve vans", department: "Dispatch", detail: "Build new delivery routes to cut fuel cost and late drops.", baseCost: 200_000, days: 5 },
      { title: "Returns pickup round", department: "Warehouse", detail: "Collect damaged and returned goods from six branches and log them.", baseCost: 150_000, days: 4 },
      { title: "Fuel card audit for the fleet", department: "Accounts", detail: "Check fuel receipts against trip sheets and flag unusual use.", baseCost: 140_000, days: 3 },
    ],
  },
  {
    id: "transportation",
    label: "Transportation",
    departments: [
      { name: "Drivers", salary: 140_000 },
      { name: "Maintenance", salary: 160_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Staff shuttle for a bank", department: "Drivers", detail: "Run morning and evening staff shuttles on two routes for a month.", baseCost: 260_000, days: 6 },
      { title: "School run contract", department: "Drivers", detail: "Pick up and drop off pupils on three routes with a trained driver.", baseCost: 230_000, days: 6 },
      { title: "Airport transfer contract", department: "Drivers", detail: "Provide on-call airport pickups for an executive team.", baseCost: 180_000, days: 5 },
      { title: "Bus brake and tyre service", department: "Maintenance", detail: "Replace brake pads, bleed the lines and fit four new tyres.", baseCost: 220_000, days: 4, heads: 2 },
      { title: "Engine overhaul for two minibuses", department: "Maintenance", detail: "Strip, repair and rebuild both engines, then road test.", baseCost: 520_000, days: 9, heads: 2 },
      { title: "Transport billing cleanup", department: "Accounts", detail: "Reconcile charter invoices and driver collections for the quarter.", baseCost: 150_000, days: 4 },
      { title: "Charter bus for a wedding", department: "Drivers", detail: "Two buses with drivers for the ceremony and reception runs.", baseCost: 140_000, days: 3 },
      { title: "Fleet fuel audit", department: "Accounts", detail: "Match fuel receipts to trip logs and report any leaks.", baseCost: 130_000, days: 3 },
      { title: "Tipper truck hire for a building site", department: "Drivers", detail: "Truck and driver for sand and gravel lifts over five days.", baseCost: 290_000, days: 5 },
      { title: "Commercial van lease with driver", department: "Drivers", detail: "One van and driver for a weekly delivery run.", baseCost: 170_000, days: 5 },
      { title: "Suspension repair for a coaster bus", department: "Maintenance", detail: "Replace shock absorbers, bushes and two leaf springs.", baseCost: 240_000, days: 4 },
    ],
  },
  {
    id: "retail",
    label: "Retail",
    departments: [
      { name: "Shop floor", salary: 120_000 },
      { name: "Stock and buying", salary: 150_000 },
      { name: "Accounts", salary: 180_000 },
      { name: "Customer service", salary: 130_000 },
    ],
    jobs: [
      { title: "Weekend shop floor cover", department: "Shop floor", detail: "Serve customers and restock shelves for four weekend shifts.", baseCost: 110_000, days: 4 },
      { title: "Restock and shelf audit for a supermarket", department: "Stock and buying", detail: "Count shelf stock, fill gaps and write the reorder list.", baseCost: 160_000, days: 4 },
      { title: "Bulk supplier order for a school", department: "Stock and buying", detail: "Source and deliver stationery and cleaning supplies for a new term.", baseCost: 230_000, days: 6 },
      { title: "Monthly sales books cleanup", department: "Accounts", detail: "Post daily sales, check cash counts and file the monthly return.", baseCost: 150_000, days: 4 },
      { title: "Festive stock display", department: "Shop floor", detail: "Set up the seasonal display and price every promo item.", baseCost: 100_000, days: 3 },
      { title: "Returns and damaged goods check", department: "Stock and buying", detail: "Sort returned goods, file claims and mark down damaged stock.", baseCost: 120_000, days: 3 },
      { title: "Cashier cover for a store", department: "Customer service", detail: "Run the till and handle customer refunds for six days.", baseCost: 130_000, days: 5 },
      { title: "Customer complaint follow-up", department: "Customer service", detail: "Call back unhappy customers and close the open complaint log.", baseCost: 90_000, days: 3 },
      { title: "Stock reorder for a neighbourhood shop", department: "Stock and buying", detail: "Check fast sellers and place the weekly supplier order.", baseCost: 140_000, days: 4 },
      { title: "Store inventory count", department: "Accounts", detail: "Count all stock lines and match them to the stock ledger.", baseCost: 170_000, days: 4 },
    ],
  },
  {
    id: "food",
    label: "Food and hospitality",
    departments: [
      { name: "Kitchen", salary: 140_000 },
      { name: "Service", salary: 110_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Lunch catering for 80 office staff", department: "Kitchen", detail: "Cook, pack and deliver hot lunch for five working days.", baseCost: 220_000, days: 5, heads: 2 },
      { title: "Event service team for a wedding", department: "Service", detail: "Ten servers, table setup and clearing for a 250-guest wedding.", baseCost: 190_000, days: 3, heads: 2 },
      { title: "Kitchen deep clean", department: "Kitchen", detail: "Degrease the extractor, scrub the floor and sanitise all worktops.", baseCost: 110_000, days: 2 },
      { title: "Weekend buffet service", department: "Service", detail: "Serve a two-day buffet and manage the food line.", baseCost: 130_000, days: 3 },
      { title: "Food cost review for a restaurant", department: "Accounts", detail: "Review supplier invoices, portion costs and wastage for the month.", baseCost: 140_000, days: 4 },
      { title: "Party small chops order", department: "Kitchen", detail: "Fry and pack 600 pieces of small chops for a corporate event.", baseCost: 120_000, days: 2 },
      { title: "Restaurant floor cover", department: "Service", detail: "Take orders, run the till and serve guests for six days.", baseCost: 140_000, days: 5 },
      { title: "Bulk meal prep for a camp", department: "Kitchen", detail: "Cook rice and stew for 300 people over three days.", baseCost: 260_000, days: 4, heads: 2 },
      { title: "Bar and drinks service for a gala", department: "Service", detail: "Set up the bar, serve drinks and manage stock for the night.", baseCost: 160_000, days: 3 },
      { title: "Cafeteria menu costing", department: "Accounts", detail: "Cost every menu item and suggest a new price list.", baseCost: 110_000, days: 3 },
    ],
  },
  {
    id: "manufacturing",
    label: "Manufacturing",
    departments: [
      { name: "Production", salary: 160_000 },
      { name: "Quality control", salary: 150_000 },
      { name: "Maintenance", salary: 170_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Packaging run for a soap maker", department: "Production", detail: "Wrap, label and box 5,000 bars for a distributor order.", baseCost: 230_000, days: 5, heads: 2 },
      { title: "Machine line servicing", department: "Maintenance", detail: "Service the filling line: belts, bearings and sensors.", baseCost: 310_000, days: 5 },
      { title: "Batch quality check for a food processor", department: "Quality control", detail: "Test three production batches and file the lab report.", baseCost: 150_000, days: 3 },
      { title: "Bottling order for a drinks brand", department: "Production", detail: "Bottle, cap and label 12,000 units in two shifts.", baseCost: 290_000, days: 6, heads: 2 },
      { title: "Generator repair on the factory floor", department: "Maintenance", detail: "Diagnose the fault, replace the alternator and test on load.", baseCost: 270_000, days: 4 },
      { title: "Cost of goods audit", department: "Accounts", detail: "Check raw material use, waste and unit cost for the quarter.", baseCost: 180_000, days: 4 },
      { title: "Pallet wrap and dispatch prep", department: "Production", detail: "Wrap, label and stage finished goods for pickup.", baseCost: 120_000, days: 3 },
      { title: "Safety inspection of the press line", department: "Quality control", detail: "Check guards, emergency stops and operator logs on the press.", baseCost: 140_000, days: 3 },
      { title: "Raw material store recount", department: "Accounts", detail: "Count raw material stock and reconcile it to the purchase ledger.", baseCost: 130_000, days: 3 },
      { title: "Conveyor belt replacement", department: "Maintenance", detail: "Change the worn belt and align the rollers on line two.", baseCost: 220_000, days: 4 },
    ],
  },
  {
    id: "real-estate",
    label: "Real estate",
    departments: [
      { name: "Property sales", salary: 160_000 },
      { name: "Lettings", salary: 150_000 },
      { name: "Valuation", salary: 180_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Letting agent for six flats at Palm Grove", department: "Lettings", detail: "Market the flats, screen tenants and sign the tenancy papers.", baseCost: 190_000, days: 5 },
      { title: "Valuation of a commercial plot", department: "Valuation", detail: "Inspect the plot, compare nearby sales and issue a valuation report.", baseCost: 200_000, days: 4 },
      { title: "Facility management for an estate", department: "Lettings", detail: "Run security, cleaners and repairs for 24 units for one month.", baseCost: 320_000, days: 7, heads: 2 },
      { title: "Rent collection for twelve units", department: "Accounts", detail: "Collect monthly rent, issue receipts and chase arrears.", baseCost: 140_000, days: 5 },
      { title: "Sales open day for a terrace", department: "Property sales", detail: "Host viewings, register buyers and follow up offers.", baseCost: 170_000, days: 4 },
      { title: "Tenant screening for a landlord", department: "Lettings", detail: "Check ID, work records and references for eight applicants.", baseCost: 110_000, days: 3 },
      { title: "Property tax assessment support", department: "Valuation", detail: "Prepare the assessment file and attend the review meeting.", baseCost: 150_000, days: 4 },
      { title: "Land title search for a buyer", department: "Property sales", detail: "Search the title register and prepare the search report.", baseCost: 160_000, days: 4 },
      { title: "Lease renewal for an office block", department: "Accounts", detail: "Review the lease terms, update the rent and collect the renewal fee.", baseCost: 130_000, days: 3 },
      { title: "Maintenance fix schedule for a block of flats", department: "Valuation", detail: "Inspect the building and price the plumbing and paint repairs.", baseCost: 120_000, days: 4 },
    ],
  },
  {
    id: "technology",
    label: "Technology",
    departments: [
      { name: "Software", salary: 180_000 },
      { name: "Support desk", salary: 140_000 },
      { name: "Networks", salary: 160_000 },
    ],
    jobs: [
      { title: "POS software setup for five shops", department: "Software", detail: "Install the till software, load stock and train the cashiers.", baseCost: 280_000, days: 6 },
      { title: "Wi-Fi network for a school", department: "Networks", detail: "Run cables, mount 14 access points and set the guest network.", baseCost: 320_000, days: 6, heads: 2 },
      { title: "Laptop repair bench", department: "Support desk", detail: "Diagnose and repair 12 staff laptops: screens, batteries and keyboards.", baseCost: 160_000, days: 4 },
      { title: "Website rebuild for a law firm", department: "Software", detail: "New pages, contact forms and a mobile layout for the firm site.", baseCost: 350_000, days: 8 },
      { title: "Server backup check", department: "Networks", detail: "Test the backups, fix the failed job and write the recovery steps.", baseCost: 140_000, days: 3 },
      { title: "Staff email migration", department: "Support desk", detail: "Move 60 mailboxes to the new host and set the phone sync.", baseCost: 180_000, days: 4 },
      { title: "Inventory app for a pharmacy", department: "Software", detail: "Set up stock, expiry alerts and daily sales reports.", baseCost: 300_000, days: 7 },
      { title: "CCTV wiring for a warehouse", department: "Networks", detail: "Install eight cameras, run the cables and set the recorder.", baseCost: 260_000, days: 5, heads: 2 },
      { title: "Printer network fix for an office", department: "Support desk", detail: "Connect the printers to the office network and set queue rules.", baseCost: 90_000, days: 2 },
      { title: "Data cleanup for a clinic records system", department: "Software", detail: "Remove duplicate patient records and fix the reporting queries.", baseCost: 210_000, days: 4 },
    ],
  },
  {
    id: "agriculture",
    label: "Agriculture",
    departments: [
      { name: "Farm work", salary: 140_000 },
      { name: "Livestock", salary: 140_000 },
      { name: "Agro-processing", salary: 150_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Maize harvest crew", department: "Farm work", detail: "Harvest, bag and move maize from four hectares.", baseCost: 190_000, days: 5, heads: 2 },
      { title: "Poultry house cleaning and feed run", department: "Livestock", detail: "Clear two broiler houses and restock feed for the week.", baseCost: 170_000, days: 4 },
      { title: "Cassava processing run", department: "Agro-processing", detail: "Peel, grate and dry two tonnes of cassava into flour.", baseCost: 220_000, days: 5, heads: 2 },
      { title: "Tomato farm irrigation lines", department: "Farm work", detail: "Lay drip lines and repair the pump across the tomato plots.", baseCost: 240_000, days: 5 },
      { title: "Feed cost review", department: "Accounts", detail: "Check feed invoices and yield records for the month.", baseCost: 110_000, days: 3 },
      { title: "Fish pond restocking", department: "Livestock", detail: "Drain, clean and restock two ponds with fingerlings.", baseCost: 260_000, days: 5 },
      { title: "Grain bagging for market", department: "Agro-processing", detail: "Bag, weigh and load 300 bags of grain for a trader.", baseCost: 150_000, days: 4 },
      { title: "Cattle pen repair", department: "Livestock", detail: "Replace broken rails and fix the water troughs.", baseCost: 130_000, days: 3 },
      { title: "Farm labour for a vegetable plot", department: "Farm work", detail: "Clear, ridge and plant a half-hectare vegetable plot.", baseCost: 110_000, days: 4 },
      { title: "Produce sales ledger cleanup", department: "Accounts", detail: "Post sales receipts and reconcile the produce ledger.", baseCost: 100_000, days: 3 },
    ],
  },
  {
    id: "professional-services",
    label: "Professional services",
    departments: [
      { name: "Consulting", salary: 200_000 },
      { name: "Accounting", salary: 180_000 },
      { name: "Legal", salary: 220_000 },
      { name: "Design", salary: 160_000 },
    ],
    jobs: [
      { title: "Business plan for a new hotel", department: "Consulting", detail: "Market study, cost model and a three-year plan for the investor.", baseCost: 260_000, days: 6 },
      { title: "Tax filing for three companies", department: "Accounting", detail: "Prepare and file the annual returns for three clients.", baseCost: 220_000, days: 5 },
      { title: "Contract drafting for a property sale", department: "Legal", detail: "Draft the sale agreement, deed of assignment and check the title.", baseCost: 240_000, days: 5 },
      { title: "Brand design for a restaurant", department: "Design", detail: "Logo, menu layout and shop front design for the new outlet.", baseCost: 180_000, days: 5 },
      { title: "Bookkeeping cleanup for a clinic", department: "Accounting", detail: "Fix six months of postings and prepare the management accounts.", baseCost: 190_000, days: 5 },
      { title: "Market study for a retail chain", department: "Consulting", detail: "Survey shoppers, check rivals and recommend three new sites.", baseCost: 230_000, days: 6 },
      { title: "Lease review for an office block", department: "Legal", detail: "Review the lease clauses and issue a risk note.", baseCost: 200_000, days: 4 },
      { title: "Pitch deck design for a startup", department: "Design", detail: "Design a 14-slide investor deck and supporting charts.", baseCost: 140_000, days: 4 },
      { title: "Internal audit for a school", department: "Accounting", detail: "Check fees, payroll and supplier payments and write the report.", baseCost: 210_000, days: 5 },
      { title: "Staff handbook and policy rewrite", department: "Consulting", detail: "Update the HR policy, leave rules and code of conduct.", baseCost: 160_000, days: 4 },
      { title: "Trademark registration support", department: "Legal", detail: "Search the register, prepare the filing and track the application.", baseCost: 170_000, days: 4 },
      { title: "Packaging design for a snack brand", department: "Design", detail: "Three pouch concepts with print-ready artwork.", baseCost: 150_000, days: 4 },
    ],
  },
  {
    id: "trading",
    label: "Trading",
    departments: [
      { name: "Sourcing", salary: 170_000 },
      { name: "Sales", salary: 150_000 },
      { name: "Distribution", salary: 160_000 },
      { name: "Accounts", salary: 180_000 },
    ],
    jobs: [
      { title: "Bulk rice order for a school", department: "Sourcing", detail: "Buy and bag 200 bags of rice from the depot.", baseCost: 240_000, days: 5 },
      { title: "Building material supply to a site", department: "Distribution", detail: "Deliver cement, rods and timber to a construction site over four days.", baseCost: 290_000, days: 6 },
      { title: "Spare parts sourcing for a fleet", department: "Sourcing", detail: "Find and buy brake parts and filters for six vans.", baseCost: 200_000, days: 4 },
      { title: "Market expansion for a distributor", department: "Sales", detail: "Visit 30 new retailers and open ten accounts.", baseCost: 170_000, days: 5 },
      { title: "Wholesale delivery round", department: "Distribution", detail: "Run a weekly supply round to 15 neighbourhood stores.", baseCost: 210_000, days: 5 },
      { title: "Trade debt reconciliation", department: "Accounts", detail: "Match customer balances and chase the overdue accounts.", baseCost: 130_000, days: 3 },
      { title: "Rice and oil restock for a store", department: "Sourcing", detail: "Buy fast-selling food lines and arrange delivery.", baseCost: 160_000, days: 4 },
      { title: "Cement supply for twenty plots", department: "Distribution", detail: "Supply 400 bags of cement across five sites.", baseCost: 270_000, days: 6 },
      { title: "Supplier price check", department: "Sales", detail: "Collect quotes from five suppliers and prepare a comparison.", baseCost: 100_000, days: 3 },
      { title: "Sales ledger posting for the month", department: "Accounts", detail: "Post invoices and receipts and reconcile the cash book.", baseCost: 120_000, days: 3 },
    ],
  },
  {
    id: "healthcare",
    label: "Healthcare-related services",
    departments: [
      { name: "Nursing", salary: 190_000 },
      { name: "Pharmacy", salary: 180_000 },
      { name: "Lab", salary: 180_000 },
      { name: "Admin", salary: 160_000 },
    ],
    jobs: [
      { title: "Locum nurse cover for a clinic", department: "Nursing", detail: "Cover day shifts for one week at a private clinic.", baseCost: 220_000, days: 5 },
      { title: "Pharmacy stock audit", department: "Pharmacy", detail: "Count drug stock, check expiry dates and file the report.", baseCost: 160_000, days: 3 },
      { title: "Lab sample collection drive", department: "Lab", detail: "Collect and process 120 test samples at a staff screening.", baseCost: 190_000, days: 3 },
      { title: "Medical records digitisation", department: "Admin", detail: "Scan and index 800 patient files into the records system.", baseCost: 180_000, days: 6 },
      { title: "Home care nursing shifts", department: "Nursing", detail: "Provide home nursing visits twice a day for two weeks.", baseCost: 250_000, days: 6 },
      { title: "Drug expiry check", department: "Pharmacy", detail: "Sort short-dated drugs and prepare the return list.", baseCost: 110_000, days: 2 },
      { title: "Health screening at a firm", department: "Lab", detail: "Run blood pressure, sugar and malaria tests for 150 staff.", baseCost: 230_000, days: 3, heads: 2 },
      { title: "Clinic reception cover", department: "Admin", detail: "Register patients, manage appointments and file cards for five days.", baseCost: 120_000, days: 4 },
      { title: "Ward equipment check", department: "Nursing", detail: "Test beds, drips and monitors and list repairable faults.", baseCost: 140_000, days: 3 },
      { title: "Pharmacy delivery run", department: "Pharmacy", detail: "Pack and deliver prescriptions to 20 home-care patients.", baseCost: 130_000, days: 3 },
    ],
  },
  {
    id: "other",
    label: "Other legal business",
    departments: [
      { name: "Operations", salary: 180_000 },
      { name: "Sales", salary: 160_000 },
      { name: "Finance", salary: 200_000 },
      { name: "Support", salary: 140_000 },
    ],
    jobs: [
      { title: "Generator servicing for a block of shops", department: "Operations", detail: "Service the shared generator and replace the oil and filters.", baseCost: 140_000, days: 3 },
      { title: "Event security cover", department: "Operations", detail: "Provide six guards for a one-day corporate event.", baseCost: 180_000, days: 3 },
      { title: "Courier errand service for an office", department: "Support", detail: "Run bank and document errands for one week.", baseCost: 100_000, days: 4 },
      { title: "Printing of 1,000 brochures", department: "Support", detail: "Design check, print and deliver 1,000 colour brochures.", baseCost: 130_000, days: 3 },
      { title: "Signage installation for a shop front", department: "Operations", detail: "Mount the sign panel, wire the lights and test it.", baseCost: 150_000, days: 3 },
      { title: "Air conditioner servicing for an office", department: "Support", detail: "Clean and service eight split units before the hot season.", baseCost: 120_000, days: 3 },
      { title: "Event ushering team", department: "Operations", detail: "Provide eight ushers for a conference day.", baseCost: 110_000, days: 2 },
      { title: "Office relocation and packing", department: "Operations", detail: "Pack, move and set up furniture for a 20-staff office.", baseCost: 220_000, days: 5, heads: 2 },
      { title: "Client outreach for a service firm", department: "Sales", detail: "Call past clients and book ten follow-up meetings.", baseCost: 120_000, days: 4 },
      { title: "Office budget review", department: "Finance", detail: "Review overheads and prepare a savings plan.", baseCost: 130_000, days: 3 },
    ],
  },
];

const WORK_TYPE_MAP = new Map(WORK_TYPES.map((type) => [type.id, type]));

export function workTypeById(id: string | null | undefined): WorkTypeDef | undefined {
  return id ? WORK_TYPE_MAP.get(id) : undefined;
}

/** Label for a work type; falls back to the raw id. */
export function workTypeLabel(id: string): string {
  return WORK_TYPE_MAP.get(id)?.label ?? id;
}

/** The fallback work type for a company without a known category. */
export const DEFAULT_WORK_TYPE = "other";

/** Normalise staff requirements stored as JSON text or an array. */
export function parseStaffRequirements(raw: unknown): { department: string; heads: number }[] {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  if (!Array.isArray(value)) return [];
  const map = new Map<string, number>();
  for (const item of value as any[]) {
    const department = String(item?.department ?? "").trim();
    if (!department) continue;
    const heads = Math.max(1, Math.round(Number(item?.heads ?? 1)));
    map.set(department, (map.get(department) ?? 0) + heads);
  }
  return Array.from(map.entries()).map(([department, heads]) => ({ department, heads }));
}
