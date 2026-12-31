(function(){
	var object_internals = new Map();
	
	// EVENT TYPES //
	
	// A base class for events
	AdvancedEvent = class extends CustomEvent
	{
		constructor(name)
		{
			super(name);
			object_internals.set(this, {});
		}
	};
	
	// ERROR TYPES //
	
	// A base class for errors
	AdvancedError = class extends Error
	{
		constructor(msg)
		{
			super(msg);
			object_internals.set(this, {});
		}
	};
	
	// This error is thrown when engine initialization fails.
	EngineInitialiationError = class extends AdvancedError
	{
		constructor(msg)
		{
			if (typeof(msg) != "string")
				msg = "Initialization error";
			super(msg);
		}
	};
	
	// CLASSES //
	
	AdvancedObject = class
	{
		constructor()
		{
			object_internals.set(this, {});
		}
	};
	
	HTMLAdvancedElement = class extends HTMLElement
	{
		constructor()
		{
			super();
			object_internals.set(this, {});
		}
		connectedCallback()
		{
			this.attachShadow({mode: "open"});
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
		attributeChangedCallback()
		{
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
		adoptedCallaback()
		{
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
	};
	
	var render_refresh = [];
	AutoRefresh = class extends AdvancedObject
	{
		constructor()
		{
			super();
			render_refresh.push(this);
		}
		
		// A virtual function
		refresh()
		{
			return;
		}
	};
	HTMLAutoRefresh = class extends HTMLElement
	{
		constructor()
		{
			super();
			render_refresh.push(this);
		}
	};
	
	var ctimer_func = null;
	
	ctimer_func = function(){
		render_refresh.forEach((v)=>{
			if ("refresh" in v)
			{
				v.refresh();
			}
		});
	};
	setInterval(ctimer_func, 100);
	
	/*
		A StorageUnit is an object that contains a map of segments.
		Each segment identifier is a 16-bit word integer, which
		supports a buffer of 65,536 bytes. To save memory, none of
		the segments are initialized until their bytes are written,
		so the `buffer` property stores the total number of segments
		loaded, followed by an array of segment identifiers, then
		for each segment identifier, a 65,536 byte buffer for that
		segment.
		
		This is the base class for any AdvancedObject that stores
		persistent data. It can be used to create a File object
		with it.
	*/
	StorageUnit = class extends AdvancedObject
	{
		constructor()
		{
			super();
			var item = object_internals.get(this);
			var map = new Map();
			item.segments = map;
		}
		
		// An ArrayBuffer containing segments.
		get buffer()
		{
			// Retrieve the segments, and compute the total size
			// of the buffer
			var item = object_internals.get(this);
			var segments = item.segments;
			var keys = Array.from(segments.keys());
			var count = keys.length;
			var base_size = 2 + count * 2;
			var segment_size = count * 65536;
			var total_size = base_size + segment_size;
			
			// Create a new ArrayBuffer
			var buffer = new ArrayBuffer(total_size);
			var dv = new DataView(buffer);
			var bytes = new Uint8Array(buffer);
			
			// Write the storage data directly into the buffer
			dv.setUint16(0, count, true);
			for (var i=0; i<count; i++)
			{
				var segid = keys[i];
				var segment = segments.get(segid);
				dv.setUint16(i*2+2, segid, true);
				var offset = base_size + i * 65536;
				bytes.set(new Uint8Array(segment), offset);
			}
			
			// Return the total buffer
			return buffer;
		}
		set buffer(v)
		{
			// Make sure the attribute is a storage unit
			if (!v instanceof ArrayBuffer)
				return;
			
			// Make sure there is enough room for the storage unit
			var total_size = v.byteLength;
			if (total_size < 4) return;
			
			// Create a DataView and check the total size
			var dv = new DataView(v);
			var count = dv.getUint16(0, true);
			var base_size = 2 + count * 2;
			var segment_size = count * 65536;
			var expected_size = base_size + segment_size;
			if (total_size < expected_size) return;
			
			// Create a segment map for each segment
			var segments = new Map();
			for (i=0; i<count; i++)
			{
				var segid = dv.getUint16(i*2+2, true);
				var offset1 = i * 65536 + base_size;
				var offset2 = offset1 + 65536;
				var segment = v.slice(offset1, offset2);
				if (!segments.has(segid))
					segments.set(segid, segment);
			}
			
			// Store the storage segment map to the output
			var item = object_internals.get(this);
			item.segments = segments;
		}
		
		// Returns a BigInt value that specifies the far pointer that
		// makes up the given segid and offset.
		static makePointer(segid, offset)
		{
			if (typeof(segid) != "number") return 0n;
			if (typeof(offset) != "number") return 0n;
			if (Number.isNaN(segid)) return 0n;
			if (Number.isNaN(offset)) return 0n;
			segid = Math.floor(segid);
			offset = Math.floor(offset);
			return (BigInt(segid&0xFFFF) << 16n) | (BigInt(offset & 0xFFFF));
		}
		
		static pointerSegment(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			return Number(ptr >> 16n) & 0xFFFF;
		}
		
		static pointerOffset(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			return Number(ptr) & 0xFFFF;
		}
		
		// Reads a slice of data from memory
		getSlice(ptr, size)
		{
			if (typeof(ptr) != "bigint") return new ArrayBuffer(0);
			if (typeof(size) != "number") return new ArrayBuffer(0);
			if (Number.isNaN(size) || (size <= 0)) return new ArrayBuffer(0);
			var sliceval = new ArrayBuffer(size);
			var bytes = new Uint8Array(sliceval);
			for (var i=0; i<size; i++)
			{
				var idb = ptr + BigInt(i);
				var b = this.getByte(idb);
				bytes[i] = b;
			}
			return bytes.buffer;
		}
		
		// Writes a slice of data into memory
		putSlice(ptr, buff)
		{
			if (typeof(ptr) != "bigint") return;
			if (!buff instanceof ArrayBuffer) return;
			var bytes = new Uint8Array(buff);
			var count = bytes.length;
			for (var i=0; i<count; i++)
			{
				var b = bytes[i];
				var idb = BigInt(i) + ptr;
				this.putByte(idb, b);
			}
		}
		
		// A method to read a fixed-length string from memory
		getString(idb, size)
		{
			if (typeof(idb) != "bigint") return "";
			if (typeof(size) != "number") return "";
			if (Number.isNaN(size)) return "";
			var bslice = this.getSlice(idb, size);
			var bytes = Array.from(new Uint8Array(bslice));
			return String.fromCharCode(...bytes);
		}
		
		// Writes a fixed-length string `str` into memory. If the
		// string is longer than `size`, it is sliced to fit the
		// given `size` value.
		putString(idb, size, str)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(size) != "number") return;
			if (Number.isNaN(size)) return;
			size = Math.ceil(size);
			if (size <= 0) return;
			
			// Create a source and destination pair
			var bytes = new Uint8Array(size);
			var src = Uint8Array.from(str, (v)=>v.toCharCode(0)&0xFFFF);
			
			// Find the minimum size that is needed to write the string
			var total = Math.min(src.length, bytes.length);
			var slice = src.slice(0, total);
			bytes.set(slice, 0);
			
			// Write into the buffer
			this.putSlice(idb, slice);
		}
		
		// A method that reads a Byte value from a buffer
		getByte(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			var segment = StorageUnit.pointerSegment(ptr);
			var offset = StorageUnit.pointerOffset(ptr);
			var item = object_internals.get(this);
			var segments = item.segments;
			if (!segments.has(segment)) return 0;
			var buffer = segments.get(segment);
			var dv = new DataView(buffer);
			return dv.getUint8(offset);
		}
		
		// A method that writes a byte directly to the buffer
		putByte(ptr, value)
		{
			if (typeof(ptr) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value) & 0xFF;
			var segid = StorageUnit.pointerSegment(ptr);
			var offset = StorageUnit.pointerOffset(ptr);
			var item = object_internals.get(this);
			var segments = item.segments;
			var buffer = new ArrayBuffer(65536);
			if (segments.has(segid))
				buffer = segments.get(segid);
			else
				segments.set(segid, buffer);
			var dv = new DataView(buffer);
			dv.setUint8(offset, value);
		}
		
		// Reads a word value into the buffer.
		getWord(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var b1 = this.getByte(idb);
			var b2 = this.getByte(idb+1);
			return (b1 >> 8) | b2;
		}
		
		// Writes a word value into the buffer.
		putWord(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value) & 0xFFFF;
			var b1 = (value >> 8) & 0xFF;
			var b2 = value & 0xFF;
			this.putByte(idb, b1);
			this.putByte(idb, b2);
		}
		
		// Reads a double-word value from the buffer.
		getDWord(idb)
		{
			if (typeof(idb) != "bigint") return;
			var w1 = this.getWord(idb);
			var w2 = this.getWord(idb+2);
			return (w1 << 16) | w2;
		}
		
		// Writes a double-word into the buffer.
		putDWord(idb, dw)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(dw) != "number") return;
			if (Number.isNaN(dw)) return;
			dw = Math.floor(dw) & 0xFFFFFFFF;
			var w1 = (dw >> 16) & 0xFFFF;
			var w2 = dw & 0xFFFF;
			this.putWord(idb, w1);
			this.putWord(idb+2, w2);
		}
		
		// Reads a short integer value from the buffer.
		getInteger(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var unsigned = this.getWord(idb);
			if (unsigned >= 32768)
				return unsigned - 65536;
			return unsigned;
		}
		
		// Writes a short integer value into the buffer.
		putInteger(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value);
			var unsigned = value;
			if (value < 0)
				unsigned = unsigned + 65536;
			unsigned = unsigned & 0xFFFF;
			this.putWord(idb, unsigned);
		}
		
		// Reads a long integer from the buffer.
		getLong(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var value = this.getDWord(idb);
			if (value >= 2147483648)
				value = value - 4294967296;
			return value;
		}
		
		// Writes a long integer value into the buffer.
		putLong(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value);
			if (value < 0)
				value = value + 4294967296;
			value = value & 0xFFFFFFFF;
			this.putDWord(idb, value);
		}
		
		// Reads an emulated floating point value from the buffer.
		// It uses a custom precision handler to determine the
		// precision of the floating point, by dividing the
		// integer value by a large value, so the result may
		// not be a valid native integer for external programs.
		getFloat(idb)
		{
			if (typeof(idb) != "bigint") return NaN;
			var lv = this.getLong(idb);
			return lv / 4194304;
		}
		
		// Writes an emulated floating point value into the buffer.
		// It uses a custom precision handler to determine the
		// precision of the floating point, by dividing the
		// integer value by a large value, so the result may
		// not be a valid native integer for external programs.
		putFloat(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value * 4194304);
			this.putLong(idb, value);
		}
	};
	
	/*
		A StepQueue enqueues Promise objects that can resolve
		immediately on the next frame, or the frame afterwards
		of up to 256 steps.
	*/
	StepQueue = class extends AdvancedObject
	{
		constructor()
		{
			super();
			var item = object_internals.get(this);
			item.queue = [];
		}
		
		async defer()
		{
			var item = object_internals.get(this);
			return await new Promise((resolve)=>{
				item.queue.push(resolve);
			});
		}
		
		refresh()
		{
			var item = object_internals.get(this);
			var queue = item.queue;
			for (var i=0; i<256; i++)
			{
				if (queue.length <= 0) break;
				var t = queue.shift();
				t();
			}
		}
	};

	/*
		A collection of color values
	*/
	var color_value_array = [
		"#000000",
		"#00007F",
		"#007F00",
		"#007F7F",
		"#7F0000",
		"#7F007F",
		"#7F7F00",
		"#BFBFBF",
		"#3F3F3F",
		"#0000FF",
		"#00FF00",
		"#00FFFF",
		"#FF0000",
		"#FF00FF",
		"#FFFF00",
		"#FFFFFF"
	];
	var color_idents = [
		"black",
		"darkblue",
		"green",
		"oceanblue",
		"darkred",
		"purple",
		"orange",
		"silver",
		"gray",
		"blue",
		"lime",
		"cyan",
		"red",
		"magenta",
		"yellow",
		"white"
	];
	var color_names = [
		"Black",
		"Dark Blue",
		"Green",
		"Oean Blue",
		"Dark Red",
		"Purple",
		"Orange",
		"Silver",
		"Gray",
		"Blue",
		"Lime",
		"Cyan",
		"Red",
		"Magenta",
		"Yellow",
		"White"
	];

	/*
		The base service object for displaying colors
	*/
	ColorService = Object.freeze({

		// Color constants
		BLACK: 0,
		DArk_BLUE: 1,
		GREEN: 2,
		OCEAN_BLUE: 3,
		DARK_RED: 4,
		PURPLE: 5,
		ORANGE: 6,
		SILVER: 7,
		GRAY: 8,
		BLUE: 9,
		LIME: 10,
		CYAN: 11,
		RED: 12,
		MAGENTA: 13,
		YELLOW: 14,
		WHITE: 15,

		// Obtain the color components given an index
		getColor(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			var va = color_value_array[id];
			if (va.slice(0, 1) != "#")
				return [0, 0, 0];
			if (va.length() != 7)
				return [0, 0, 0];
			var r = va.slice(1, 3);
			var g = va.slice(3, 5);
			var b = va.slice(5, 7);
			r = Number.parseInt(r, 16);
			g = Number.parseInt(g, 16);
			b = Number.parseInt(b, 16);
			if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b))
				return [0, 0, 0];

			return [r/255, g/255, b/255];
		},

		// Obtain the identifier of a given color
		getColorIdentifier(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			return color_idents[id];
		},

		// Obtain the name of a color given its ID
		getColorName(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			return color_names[id];
		},

		// Find the nearest Color ID
		nearestColor(r, g, b)
		{
			if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b))
				return NaN;
			var vmin = 1;
			var vmax = 0;
			var imin = NaN;
			var imax = NaN;
			var v = (r + g + b) / 3;
			
			// Iterate through each entry, to determine which index is closer
			for (var id=0; id<16; id++)
			{
				var [rv, gv, bv] = ColorService.getColor(id);
				var iv = (rv + gv + bv) / 3;
				if (iv < vmin && iv >= v)
				{
					vmin = iv;
					imin = id;
				}
				if (iv >= vmax && iv < v)
				{
					vmax = iv;
					imax = id;
				}
			}

			if (Number.isNaN(imax)) return imin;
			return imax;
		}
	});

	FilterText = async function(msg)
	{
		var res = msg;
		var original = msg;
		var obj = await new Promise(async (resolve, reject)=>{
			var req = new XMLHttpRequest();
			req.responseType = "json";
			req.open("GET", "https://knights-of-valiance.github.io/knights-of-valiance/resrc/misc/json/profanity_list.json")
			req.onload = ()=>{
				if (req.status != 200)
				{
					resolve(null);
					return;
				}
				var result = req.response;
				var keys = Object.keys(result);
				var reasons = [];

				// Go through each category and process its results
				keys.forEach((v)=>{
					var blacklist = v.blacklist;
					var replacement = v.more_acceptable;
					// If there are no suggestions, then the default is to
					// replace each match with its asterisks.
					if (!replacement instanceof Array)
					{
						blacklist.forEach((ent)=>{
							var k = "#".repeat(ent.length);
							res = res.replaceAll(ent, k);
						});
						return;
					}

					// If there are suggestions, one is picked at random.
					blacklist.forEach((ent)=>{
						var rnd = Math.random() * replacement.length;
						rnd = Math.floor(rnd);
						var rep = replacement[rnd];
						if (rep)
						{
							res = res.replaceAll(ent, rep);
						}
					});
				});
				var obj = {};
				var meta = {};
				meta.text = res;
				object_internals.set(obj, meta);
				obj.__proto__ = FilterText.prototype;
				resolve(obj);
			};
			req.onerror = ()=>{
				resolve(null);
			};
			req.onabort = ()=>{
				resolve(null);
			};
			req.send("");
		});

		return obj;
	};

	FilterText.prototype = {

		get text()
		{
			var meta = object_internals.get(this);
			return meta.text;
		}

	};

	if ("LanguageModel" in globalThis)
	{
		HTMLChatbotPanel = class extends HTMLAdvancedElement
		{
			constructor()
			{
				super();
				var meta = object_internals.get(this);
				meta.mode = "main";
				meta.body = null;
				meta.model = null;
				meta.status = null;
				meta.input = null;
				meta.statusText = "";
				meta.incomingRequest = null;
				meta.init_resolve = ()=>{};
				meta.init_reject = ()=>{};
				var promise = new Promise((resolve, reject)=>{
					meta.init_resolve = resolve;
					meta.init_reject = reject;
				})
				meta.promise = promise;
			}
			connectedCallback()
			{
				var root = this.attachShadow({mode: "open"});
				var meta = object_internals.get(this);
				var style = document.createElement("style");
				style.innerText = `
					* {
						box-sizing: border-box;
					}
					main
					{
						background: #F3F1F0;
						color: #303030;
						font: 14pt sans-serif;
						overflow: auto;
					}
					a
					{
						text-decoration: solid underline;
					}
					input[type="text"]
					{
						background: #70A3FF;
						color: #303740;
						font: 10pt sans-serif;
						padding: 0.2cm;
						border-radius: 0.18cm;
						box-shadow: inset 0.2cm 0.2cm -0.3cm #0000007F, inset -0.15cm -0.15cm 0.2cm #FFFFFF7F;
					}
				`;

				root.appendChild(style);

				var main = document.createElement("main");
				root.appendChild(main);

				var base = document.createElement("div");
				base.style = `
					position: absolute;
					left: 0%;
					top: 0%;
					width: 100%;
					height: calc((100%) - (14pt) - (0.3cm) - (2px));
					overflow: auto;
					text-align: center;
					box-align: center;
				`;
				main.appendChild(base);
				var slot = document.createElement("slot");
				base.appendChild(slot);
				meta.body = base;

				var content_warning = document.createElement("div");
				base.appendChild(content_warning);
				content_warning.innerText = "This element is powered by AI and can make mistakes.";
				
				// Status header
				var status_header = document.createElement("div");
				base.appendChild(status_header);
				status_header.style = `
					width: 100%;
					overflow: none;
					padding: 0.3cm 0.05cm;
					font: 14pt sans-serif;
				`;
				status_header.innerText = "Type in a prompt to continue.";
				meta.status = status_header;
				meta.statusText = "";
				
				var footer = document.createElement("footer");
				footer.style = `
					position: absolute;
					left: 0%;
					top: calc((100%0) - (14pt) - (0.3cm) - (2px));
					width: 100%;
					height: calc((14pt) + (0.3cm) + (2px));
					overflow: auto;
				`;

				main.appendChild(footer);

				var input = document.createElement("input");
				input.style = `
					position: absolute;
					left: 0%;
					top: 0%;
					width: calc((100%) - (200px));
					height: 100%;
					overflow: auto;
					font: 14pt sans-serif;
				`;
				input.type = "text";
				footer.appendChild(input);

				var btn = document.createElement("button");
				btn.style = `
					position: absolute;
					left: calc((100%) - (200px));
					top: 0%;
					width: 200px;
					height: 100%;
					overflow: auto;
					font: 14pt sans-serif;
				`;
				footer.appendChild(btn);

				btn.onclick = async (ev)=>{
					if (ev.button != 0)
						ev.preventDefault();
					else
					{
						var text = input.text;
						input.text = "";
						await this.prompt(text);
					}
				}

				meta.input = input;

				meta.init_resolve();
			}
			get input()
			{
				var meta = object_internals.get(this);
				if (meta.input === null)
					return null;
				return meta.input.text;
			}
			set input(t)
			{
				if (typeof(t) == "string")
				{
					var meta = object_internals.get(this);
					if (meta.input !== null)
						meta.input.text = t;
				}
			}

			get model()
			{
				var meta = object_internals.get(this);
				var expectedInputs = [
					{
						type: "text",
						languages: "en"
					}
				];
				var expectedOutputs = [];
				var initialPrompts = [];
				expectedOutputs.push({
					type: "text",
					languages: ["en"]
				});
				if (this.hasAttribute("prompt"))
				{
					var prompt_text = this.getAttribute("prompt");
					initialPrompts.push({
						role: "system",
						content: {
							type: "text",
							value: prompt_text
						},
						prefix: false
					})
				}
				return {
					expectedInputs: expectedInputs,
					expectedOutputs: expectedOutputs,
					initialPrompts: initialPrompts
				}
			}

			async prompt(text)
			{
				if (typeof(text) != "string") return;
				var meta = object_internals.get(this);
				try {
					if (meta.model === null)
					{
						var src = this.model;
						var available = await LanguageModel.availability(src);
						if (available == "available")
						{
							var model = await LanguageModel.create(src);
							meta.model = model;
							meta.init_resolve();
							meta.status.innerText = "Ready";
							model.oncontextoverflow = async ()=>{
								var alert = document.createElement("div");
								alert.classList.add("warning");
								var hdr = document.createElement("h1");
								hdr.innerText = "You have reached the limit!":
								alert.appendChild(hdr);
								var body = document.createElement("p");
								body.innerText = "Visit your browser's website to learn how to upgrade.";
								alert.appendChild(body);
								meta.body.appendChild(alert);
								model.destroy();
								meta.model = null;
								meta.status.innerText = "Quota exceeded. Try again.";
							};
						}
					}
				}
				catch (err)
				{
					var errmsg = document.createElement("div");
					errmsg.classList.add("error");
					meta.body.appendChild(errmsg);
					errmsg.innerText = err.message;
					return;
				}
				var input = {
					role: "user",
					content: {
						type: "text",
						value: text
					},
					prefix: false
				}
				var pbox_main = document.createElement("article");
				meta.body.appendChild(pbox_main);
				var b = document.createElement("b");
				pbox_main.appendChild(b);
				b.innerText = "User: ";
				var c = document.createElement("span");
				c.style = `
					font-style: lighter;
					color: #36321F;
				`;
				pbox_main.appendChild(c);
				c.innerText = text;
				var response = "";
				try {
					response = await meta.model.prompt(text)
				}
				catch (err)
				{
					var errmsg = document.createElement("div");
					errmsg.classList.add("error");
					meta.body.appendChild(errmsg);
					errmsg.innerText = err.message;
					return;
				}
				var box = document.createElement("article");
				meta.body.appendChild(box);
				var rxt = document.createElement("b");
				rxt.innerText = "Response: ";
				box.appendChild(rxt);
				var rxp = document.createElement("span");
				rxp.innerText = response;
				box.appendChild(rxp);
			}
		};
		customElements.define("chatbot-panel", HTMLChatbotPanel);
	}
	
	/*
		The basic unit of gaming. This is where player formation is stored.
	*/
	Game = class extends StorageUnit
	{
		// The difficulty level of the game
		static Difficulty = Object.freeze({
			
			// Easy difficulty. Player can save, and restores from the previous
			// warp location.
			EASY: 0,

			// Modest and balanced difficulty. Player will respawn from the most recenlty
			// visited Inn, and is limited to saving progress within an Inn check-in.
			MEDIUM: 1,

			// Great for expert gamers. The player may respawn only within the first
			// known location of the current chapter, and can only save progress
			// when prompted at the end of each chapter.
			HARD: 2

		});

		// Character selection. See the "characters" directory.
		static CharacterID = Object.freeze({

			FLUFFTAIL: 0,
			TY: 1
			
		});

		// Stat condition to display
		static StatCondition = Object.freeze({

			HEALTH: 0,
			MANA: 1,
			LUCK: 2,
			AGILITY: 3,
			STAMINA: 4,
			CHARISMA: 5,
			INTELLIGENCE: 6,
			STRENGTH: 7

		});

		// The layout of the UI
		static UILayoutMode = Object.freeze({

			NONE: 0,
			MINIMAL: 1,
			MODERATE: 2,
			DETAILED: 3

		});

		// Constructor
		constructor()
		{
			super();

			// Initial stat values
			for (var i=0; i<2; i++)
			{
				for (var j=0; j<8; j++)
				{
					this.setStatValue(i, j, 10);
				}
			}
		}
		
		// Word values for different data types (compressed into bits)
		get generalWord()
		{
			return this.getWord(0n);
		}
		set generalWord(v)
		{
			this.putWord(0n, v);
		}
		get audioWord()
		{
			return this.getWord(2n);
		}
		set audioWord(v)
		{
			this.putWord(2n, v);
		}
		get videoWord()
		{
			return this.getWord(4n);
		}
		set videoWord(v)
		{
			this.putWord(4n, v);
		}
		get inputWord()
		{
			return this.getWord(6n);
		}
		set inputWord(v)
		{
			this.putWord(6n, v);
		}

		getStatValue(character, stat)
		{
			if (typeof(character) != "number")
				return 0;
			if (typeof(stat) != "number")
				return 0;
			if (!Number.isInt(character))
				return 0;
			if (!Number.isInt(stat))
				return 0;
			if (character < 0 || character >= 2)
				return 0;
			if (stat < 0 || stat >= 8)
				return 0;
			var addr = mk_fp(0x10, character*8+stat*2);
			return this.getWord(addr)
		}

		setStatValue(character, stat, value)
		{
			if (typeof(character) != "number")
				return;
			if (typeof(stat) != "number")
				return;
			if (typeof(value) != "number")
				return;
			if (!Number.isInt(character))
				return;
			if (!Number.isInt(stat))
				return;
			if (character < 0 || character >= 2)
				return;
			if (stat < 0 || stat >= 8)
				return;
			var addr = StorageUnit.makePointer(0x10, character*8+stat*2);
			this.putWord(addr, value);
		}

		// An integer value that defines the difficulty
		get difficulty()
		{
			var gw = this.generalWord;
			return (gw & 0x3)
		}
		set difficulty(v)
		{
			if (!Number.isInt(v)) return;
			v = v & 0x3;
			if (v >= 3) return;
			var gw = this.generalWord;
			var wm = gw & (~0x3);
			gw = wb | v;
			this.generalWord = gw;
		}

		// Selected character from the previous action
		get selectedCharacter()
		{
			var gw = this.generalWord;
			gw = gw >> 2;
			return (gw & 0x1);
		}
		set selectedCharacter(v)
		{
			if (!Number.isInt(v)) return;
			v &= 0x1;
			var gw = this.generalWord;
			var wv = v << 2;
			var hw = gw & ~(0x1 << 2);
			this.generalWord = hw | wv;
		}

		// The state of the game's save data. Set if the game is being saved.
		// This is implemented so that the player can be presented with a
		// message if the engine crashes.
		get recoveryState()
		{
			return (this.generalWord & 0x10) != 0;
		}
		set recoveryState(v)
		{
			if (v)
				this.generalWord |= 0x10;
			else
				this.generalWord &= 0x10;
		}

		// Last known player world identifier
		get worldId()
		{
			var addr = StorageUnit.makePointer(0x22, 0);
			return this.getString(addr, 0x40);
		}
		set worldId(s)
		{
			var addr = StorageUnit.makePointer(0x22, 0);
			this.putString(addr, 0x40);
		}

		// Last known X coordinate
		get worldX()
		{
			var addr = StorageUnit.makePointer(0x22, 0x40);
			return this.getWord(addr);
		}
		set worldX(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x40);
			this.putWord(addr, v);
		}

		// Last known Y coordinate
		get worldY()
		{
			var addr = StorageUnit.makePointer(0x22, 0x42);
			return this.getWord(addr);
		}
		set worldY(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x42);
			this.putWord(addr, v);
		}

		// The total number of available respawn chances. By using each one,
		// the player can respawn at the most recently recorded position.
		get availableRespawnChances()
		{
			var addr = StorageUnit.makePointer(0x22, 0x48);
			return this.getWord(addr);
		}
		set availableRespawnChances(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x48);
			this.putWord(addr, v);
		}

		// Whether the player has used the first Respawn Chance. This will
		// only be useful if the difficulty is set to Hard. Once the first
		// Respawn Chance is used, the party can no longer Warp outside
		// of battle, and suffers with a reduction in defense.
		get hasUsedRespawnChance()
		{
			return (this.generalWord & 0x100) != 0;
		}
		set hasUsedRespawnChance(v)
		{
			if (v)
				this.generalWord |= 0x100;
			else
				this.generalWord &= ~0x100;
		}

		// Whether the game has detected cheating. If this flag is set, then
		// the game usually would alter its mechanics to make gameplay more
		// difficult.
		get cheatDetected()
		{
			return (this.generalWord & 0x200) != 0;
		}
		set cheatDetected(v)
		{
			if (v)
				this.generalWord |= 0x200;
			else
				this.generalWord &= ~0x200;
		}

		// This flag is set when the game is completed.
		get isCompleted()
		{
			return (this.generalWord & 0x8000) != 0;
		}
		set isCompleted(v)
		{
			if (v)
				this.generalWord |= 0x8000;
			else
				this.generalWord &= ~0x8000;
		}

		// Whether or not the user has consented to having gameplay data
		// logged. The implementation should comply with this, and only
		// post gameplay data to webhooks when necessary.
		get optedIn()
		{
			return (this.generalWord & 0x400) != 0;
		}
		set optedIn(v)
		{
			if (v)
				this.generalWord |= 0x400;
			else
				this.generalWord &= ~0x400;
		}

		// The user's preferred UI layout
		get uiLayout()
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			return this.getByte(addr);
		}
		set uiLayout(v)
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			if (!Number.isInt(v)) return;
			if (v < 0 || v >= 4) return;
			this.putByte(addr, v);
		}

		// Maximum optimized tiles to draw past the boundaries of the viewport.
		// The engine may cull tiles past this margin.
		get maxTilePadding()
		{
			var addr = StorageUnit.makePointer(0x2, 0x0);
			return this.getWord(addr);
		}
		set maxTilePadding(v)
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			if (!Number.isInt(v)) return;
			v = Math.min(v, 4096);
			this.putWord(addr, v);
		}
	};

	setInterval(()=>{
		Array.from(object_internals.values()).forEach((v)=>{
			if ("refresh" in v)
				v.refresh();
		});
	}, 100);
})();