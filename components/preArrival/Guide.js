// Shared visual language and trailer artwork from Magmo's local SiteSetupGuide.
const ink = "#1c3c50",
  teal = "#147e7a",
  sea = "#74c4b9",
  orange = "#f49a45",
  fog = "#e4edeb",
  steel = "#acc5cb",
  pale = "#f9fbf9",
  paper = "#faf6ec";

function Box({ x, y, w, h, r = 4, c = pale, ...props }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={c} {...props} />;
}
function Vents({ x, y, w, n = 5, step = 6 }) {
  return (
    <g strokeWidth="2">
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${x} ${y + i * step}h${w}`} />
      ))}
    </g>
  );
}
function Frame({ x = 24, y = 22, w = 480, h = 196 }) {
  const corners = `M${x} ${y + 16}v-16h19 M${x + w - 19} ${y}h19v16 M${x} ${y + h - 16}v16h19 M${x + w - 19} ${y + h}h19v-16`;
  return (
    <g fill="none">
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        strokeDasharray="5 8"
        stroke={teal}
        strokeWidth="1.7"
        opacity=".65"
      />
      <path d={corners} stroke="white" strokeWidth="7" />
      <path d={corners} stroke={teal} strokeWidth="4" />
    </g>
  );
}

function Yard() {
  return (
    <g stroke="none">
      <rect width="528" height="240" fill={paper} />
      <circle cx="445" cy="56" r="30" fill="#fbd7a0" />
      <path
        d="M0 110 52 79l29 13 54-43 78 55 88-54 96 55 54-18 77 32v70H0"
        fill="#e0e9e5"
      />
      <path
        d="M0 138q25-36 53-12 21-34 51-18l286 34q17-29 47-13 14-37 40-29 32 3 51-15v94H0"
        fill="#c4dcd5"
      />
      <path d="M0 170h528v70H0" fill="#e6e5dc" />
      <path d="M0 170h528" stroke="#a6c1bd" strokeWidth="2" />
      <path d="M-5 222l98-33h34L45 222m488 0-98-33h-34l82 33" fill={pale} />
    </g>
  );
}

function Wheel({ x }) {
  return (
    <g transform={`translate(${x} 171)`}>
      <circle r="22" fill={ink} />
      <circle r="14" fill={steel} />
      <circle r="8" fill={pale} />
      <circle r="3" fill={ink} />
    </g>
  );
}

function Side({ driver }) {
  return (
    <g transform={driver ? "translate(528 0) scale(-1 1)" : undefined}>
      <ellipse
        cx="264"
        cy="193"
        rx="214"
        ry="8"
        fill={ink}
        opacity=".16"
        stroke="none"
      />
      <path d="M83 136h364v33H253l-12-8H105z" fill="#526978" />
      <path d="M118 161v30m-10 1h20m306-26v25m-9 1h18" strokeWidth="6" />
      {[296, 344, 392].map((x) => (
        <Wheel key={x} x={x} />
      ))}
      <Box x={67} y={45} w={394} h={109} r={8} />
      <path d="M69 123h390v26H69z" fill={fog} stroke="none" />
      <path
        d="M69 98h105l30-17h255v19H211l-30 17H69z"
        fill={teal}
        stroke="none"
      />
      <path d="M69 122h113l31-17h246" stroke={orange} strokeWidth="4" />
      <path d="M69 54h390M69 145h390" strokeWidth="1.7" />
      <Box x={86} y={62} w={58} h={74} r={5} c={fog} />
      <Vents x={97} y={73} w={36} n={8} />
      <path d="M96 126h38" stroke={teal} strokeWidth="5" />
      {[161, 195, 229].map((x) => (
        <g key={x}>
          <Box x={x} y={128} w={32} h={16} r={2} strokeWidth={1.6} />
          <path d={`M${x + 13} 133h6`} strokeWidth="2" />
        </g>
      ))}
      {driver ? (
        <g>
          <Box x={274} y={63} w={107} h={67} strokeWidth="2" />
          <path d="M275 81h105v19H275" fill={teal} stroke="none" />
          <path d="M275 105h105" stroke={orange} strokeWidth="4" />
          <path d="M328 65v64m-20-10h8m23 0h8" />
        </g>
      ) : (
        <g>
          <Box x={216} y={59} w={46} h={92} r={4} />
          <Box x={222} y={67} w={34} h={34} c={steel} />
          <path d="M226 89l16-17m-8 22 16-17" stroke={pale} />
          <path d="M246 112h9" />
          <Box x={204} y={151} w={71} h={8} r={2} c={steel} />
          <Box x={305} y={61} w={53} h={30} r={5} c="#8fb5bc" />
          <path d="M310 85l19-19m-8 20 20-20" stroke={pale} />
        </g>
      )}
      <Box x={406} y={61} w={35} h={68} r={4} />
      <Vents x={414} y={72} w={19} n={5} />
      <path d="M413 118h9" />
      {[81, 229, 371, 448].map((x) => (
        <path key={x} d={`M${x} 49h6`} stroke={orange} strokeWidth="4" />
      ))}
      <path
        d="M80 149h124m76 0h136"
        stroke="#c75b36"
        strokeDasharray="16 13"
        strokeWidth="4"
      />
    </g>
  );
}

function Board({ x = 288, y = 31 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(5 65 85)`}>
      <Box x={0} y={0} w={135} h={174} r={10} c={teal} />
      <Box x={10} y={11} w={115} h={152} r={4} />
      <Box x={40} y={-6} w={55} h={25} r={5} c={orange} />
      {[37, 72, 107].map((j, i) => (
        <g key={j}>
          <Box x={23} y={j} w={20} h={20} r={4} c={fog} />
          {i < 2 && (
            <path d={`M27 ${j + 9}l5 5 12-14`} stroke={teal} strokeWidth="4" />
          )}
          <path
            d={`M56 ${j + 4}h52m-52 11h38`}
            stroke="#658592"
            strokeWidth="4"
          />
        </g>
      ))}
    </g>
  );
}

function Injector() {
  return (
    <g>
      <ellipse
        cx="266"
        cy="210"
        rx="94"
        ry="10"
        fill={ink}
        opacity=".14"
        stroke="none"
      />
      <Box x={257} y={105} w={18} h={84} c={steel} />
      <path d="M262 144v38" stroke={pale} strokeWidth="4" />
      <Box x={251} y={137} w={30} h={10} c={teal} />
      <path d="M231 112v31c0 24-29 24-29-3v-26" strokeWidth="5" />
      <path
        d="M207 189l48-12h22l48 12q12 4 8 11h-15l-45-9h-14l-45 9h-15q-4-7 8-11Z"
        fill={pale}
      />
      <Box x={255} y={175} w={22} h={27} r={7} c={steel} />
      {[207, 266, 325].map((x) => (
        <g key={x} transform={`translate(${x} ${x === 266 ? 206 : 202})`}>
          <circle r="9" fill={ink} />
          <circle r="4" fill={steel} stroke="none" />
        </g>
      ))}
      <g transform="rotate(-8 266 96)">
        <path d="M188 58h-17q-12 0-12 12v36q0 12 12 12h17" strokeWidth="11" />
        <path
          d="M188 58h-17q-12 0-12 12v36q0 12 12 12h17"
          strokeWidth="5"
          stroke={sea}
        />
        <Box x={181} y={45} w={157} h={88} r={22} c={steel} />
        <Box x={181} y={41} w={157} h={82} r={22} />
        <Box x={192} y={53} w={77} h={58} r={10} c={ink} />
        {[teal, orange].map((color, i) => (
          <g transform={`translate(0 ${i * 36})`} key={color}>
            <Box x={312} y={48} w={43} h={32} r={8} c={color} />
            <path d="M350 51h73l16 9h12v8h-12l-16 9h-73Z" fill="#dcf4f3" />
            <path d="M351 60h26v8h-26" fill={steel} strokeWidth="2" />
            <Box x={373} y={54} w={8} h={20} r={2} c={color} strokeWidth={2} />
            <path d="M389 75v-7m9 7v-4m9 4v-7m9 7v-4" strokeWidth="2" />
            <path d="M386 57h34" stroke="white" strokeWidth="4" />
            <Box x={341} y={46} w={10} h={36} c={pale} />
            <circle cx={289} cy={64} r={12} fill={fog} />
            <circle cx={289} cy={64} r={6} fill={color} stroke="none" />
          </g>
        ))}
        <g stroke="none">
          <Box x={202} y={63} w={56} h={14} r={3} c="#53707e" />
          <Box x={202} y={86} w={56} h={14} r={3} c="#53707e" />
          <circle cx={210} cy={70} r={4} fill={sea} />
          <circle cx={210} cy={93} r={4} fill={orange} />
        </g>
        <path d="M221 70h26m-26 23h16" strokeWidth="4" stroke={pale} />
        <circle cx={262} cy={128} r={14} fill={teal} />
        <circle cx={262} cy={128} r={6} fill={pale} />
      </g>
    </g>
  );
}

const captions = {
  injector: "Mobile imaging trailer and a contrast injector on a wheeled stand",
  start: "AIS mobile imaging trailer and site checklist",
  clearance: "Measure open space on every side of the trailer",
  power: "Trace the cable route from the landing pad to site power",
  entry: "Trace the accessible path to the nearest entrance",
  water: "Trace the hose route to the nearest spigot",
  contacts: "Confirm a contact for every department",
  review: "Check the observations and photos before sending",
};
function Station({ kind }) {
  return (
    <g transform="translate(361 47)">
      <Box x={-9} y={0} w={127} h={126} c={pale} r={10} />
      {kind === "entry" ? (
        <>
          <Box x={15} y={21} w={80} h={102} c={steel} />
          <path d="M55 23v99M42 73v18m26-18v18M21 26v30h67V26" fill={fog} />
          <path d="M-10 123h129l19 16H-30z" fill={fog} />
        </>
      ) : kind === "water" ? (
        <>
          <path d="M20 84V60h40q25 0 25 24" strokeWidth="21" />
          <path d="M20 84V60h40q25 0 25 24" stroke={steel} strokeWidth="14" />
          <path d="M48 49V25M27 25h42" strokeWidth="8" />
          <path d="M27 25h42" stroke={orange} strokeWidth="5" />
          <path d="M85 91q-14 18 0 20 14-2 0-20" fill={sea} />
        </>
      ) : (
        <>
          <Box x={11} y={14} w={86} h={96} c={fog} />
          <circle cx="54" cy="75" r="22" fill={teal} />
          <path d="M33 35h42M33 42h28" strokeWidth="4" />
          <path d="M32 72h44l-6-9H39z" fill={steel} />
          <path d="M57 83v19" strokeWidth="8" />
        </>
      )}
    </g>
  );
}
export default function Guide({ kind = "start" }) {
  const station = ["power", "entry", "water"].includes(kind);
  return (
    <svg
      viewBox="0 0 528 240"
      role="img"
      aria-label={captions[kind]}
      width="100%"
      style={{ display: "block" }}
      stroke={ink}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <Yard />
      {kind === "injector" ? (
        <>
          <g transform="translate(-22 59) scale(.65)">
            <Side />
          </g>
          <g transform="translate(108 17) scale(.89)">
            <Injector />
          </g>
        </>
      ) : kind === "clearance" ? (
        <>
          <g transform="translate(72 22) scale(.72)">
            <Side />
          </g>
          <Frame x={57} y={33} w={415} h={167} />
          <path
            d="M58 211h413m-405-7-8 7 8 7m398-14 8 7-8 7M41 35v166m-6-159 6-7 6 7m-12 152 6 7 6-7"
            stroke={teal}
          />
        </>
      ) : station ? (
        <>
          <g transform="translate(-14 57) scale(.69)">
            <Side />
          </g>
          <Station kind={kind} />
          <path
            d="M180 192v15h236v-27"
            stroke={teal}
            strokeWidth="5"
            strokeDasharray="8 9"
          />
          <circle cx="180" cy="192" r="5" fill={orange} />
          <circle cx="416" cy="180" r="5" fill={orange} />
        </>
      ) : (
        <>
          <g transform="translate(-12 22) scale(.84)">
            <Side />
          </g>
          <Board x={311} />
        </>
      )}
    </svg>
  );
}
