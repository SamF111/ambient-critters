// scripts/spatial/pointNeighbourhood.js
// Purpose: Build fixed-radius point neighbourhoods cooperatively for graph preparation.
export function* createPointNeighbourhoodSteps(points,radius) {
  const cells=new Map();
  let count=0;
  for (const point of points) {
    const key=`${Math.floor(point.x/radius)}:${Math.floor(point.y/radius)}`;
    let cell=cells.get(key);
    if (!cell) cells.set(key,cell=[]);
    cell.push(point);
    if (++count%64===0) yield 'point-buckets';
  }
  return (x,y)=>{
    const result=[];
    for(let cx=Math.floor((x-radius)/radius);cx<=Math.floor((x+radius)/radius);cx++) {
      for(let cy=Math.floor((y-radius)/radius);cy<=Math.floor((y+radius)/radius);cy++) {
        const cell=cells.get(`${cx}:${cy}`);
        if(cell) for(const point of cell) result.push(point);
      }
    }
    return result;
  };
}
