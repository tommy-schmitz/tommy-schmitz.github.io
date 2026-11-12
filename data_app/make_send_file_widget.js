const make_send_file_widget = ({send_encrypted_data}) => {
  const CHUNK = 50000;  // bytes

  let receipt_buffer = new Uint8Array(0);
  let receipt_filename = '';
  let highest_ack = 0;

  const handle_file_piece = ({file_total_size, data, index, filename}) => {
    if(index % (CHUNK*10) === 0)
      send_encrypted_data({type: 'file piece ack', index});
    if(receipt_buffer.length !== file_total_size)
      receipt_buffer = new Uint8Array(file_total_size);
    receipt_filename = filename;
    receipt_buffer.set(decode_binary(data), index);
  };

  const handle_file_piece_ack = ({index}) => {
    highest_ack = index;
  };

  const make_send_file_button = ({parent, send_encrypted_data}) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    input.onchange = async() => {
      const file = input.files[0];
      const buf = new Uint8Array(await file.arrayBuffer());
      console.log({name: file.name, len: buf.length});
      highest_ack = 0;
      for(let i=0; i<buf.length; i+=CHUNK) {
        await send_encrypted_data({
          type: 'file piece',
          filename: file.name,
          file_total_size: buf.length,
          index: i,
          data: encode_binary(buf.subarray(i, i+CHUNK)),
        });
        console.log('sent chunk ' + (i/CHUNK));
        await sleep(0);
        while(highest_ack < i - CHUNK*20)
          await sleep(1000);
      }
    };

    const elem = document.createElement('button');
    elem.innerText = 'Send file';
    elem.addEventListener('click', () => {
      input.click();
    });

    elem.append(input);

    parent.appendChild(elem);
  };

  const make_receive_file_button = ({parent}) => {
    const elem = document.createElement('button');
    elem.innerText = 'Receive file';
    elem.addEventListener('click', async() => {
      const blob = new Blob([receipt_buffer], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = receipt_filename;
      a.click();
      URL.revokeObjectURL(url);

  //    const handle = await window.showSaveFilePicker();
  //    const writable = await handle.createWritable();
  //    try {
  //      await writable.write('hello world');
  //    } finally {
  //      await writable.close();
  //    }
    });
    parent.appendChild(elem);
  };

  const send_file_widget = document.createElement('div');
  send_file_widget.style.cssText = `\
    position: absolute;
    left: 200px;
    top: 5px;
    width: 300px;
    height: 30px;
    border: 1px solid black;
  `;

  make_send_file_button({parent: send_file_widget, send_encrypted_data});
  make_receive_file_button({parent: send_file_widget});

  return {elem: send_file_widget, handle_file_piece, handle_file_piece_ack};
};
